import {
  CSRF_HEADER,
  createFetchHttpClient,
  readCsrfToken,
  type HttpClient,
} from '@konnectere/contracts';
import type {
  Activity,
  Board,
  Company,
  Contact,
  Dashboard,
  Deal,
  ImportReport,
  ListQuery,
  Page,
  Pipeline,
  Query,
  Stage,
  Tag,
} from './types';

export const DEFAULT_CRM_BASE_URL = '/api/crm/v1';

/** Cuerpo de escritura: los campos del recurso. La versión esperada viaja aparte (`version`). */
export type Body = Record<string, unknown>;

export interface Resource<T> {
  list(query?: ListQuery): Promise<Page<T>>;
  get(id: string): Promise<T>;
  create(input: Body): Promise<T>;
  /** `version` = la que el cliente leyó; el BFF responde 409 si cambió. */
  update(id: string, version: number, patch: Body): Promise<T>;
  remove(id: string, version?: number): Promise<void>;
}

export interface CrmClient {
  readonly baseUrl: string;
  dashboard(pipelineId?: string): Promise<Dashboard>;
  companies: Resource<Company> & { timeline(id: string, cursor?: string): Promise<Page<Activity>> };
  contacts: Resource<Contact> & {
    timeline(id: string, cursor?: string): Promise<Page<Activity>>;
    importCsv(file: Blob): Promise<ImportReport>;
    /** URL de descarga del export (navegación; la cookie de sesión viaja sola). */
    exportUrl(query?: Query): string;
  };
  deals: Resource<Deal> & {
    board(query?: { pipelineId?: string; q?: string }): Promise<Board>;
    moveStage(id: string, version: number, stageId: string): Promise<Deal>;
  };
  activities: Resource<Activity>;
  pipelines: {
    list(): Promise<Pipeline[]>;
    create(input: Body): Promise<Pipeline>;
    update(id: string, version: number, patch: Body): Promise<Pipeline>;
    remove(id: string): Promise<void>;
    addStage(id: string, input: Body): Promise<Pipeline>;
    updateStage(id: string, stageId: string, version: number, patch: Body): Promise<Pipeline>;
    removeStage(id: string, stageId: string): Promise<Pipeline>;
    reorder(id: string, stageIds: string[]): Promise<Pipeline>;
  };
  tags: { list(): Promise<Tag[]>; create(name: string, color?: string): Promise<Tag> };
}

function clean(query: ListQuery | Query | undefined): Query {
  const out: Query = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') out[key] = value;
  }
  return out;
}

function resource<T>(http: HttpClient, path: string): Resource<T> {
  return {
    list: (query) => http.get<Page<T>>(path, { query: clean(query) }),
    get: (id) => http.get<T>(`${path}/${id}`),
    create: (input) => http.post<T>(path, input),
    update: (id, version, patch) => http.patch<T>(`${path}/${id}`, { ...patch, version }),
    remove: async (id, version) => {
      await http.delete(
        `${path}/${id}`,
        version === undefined ? {} : { headers: { 'If-Match': `"${version}"` } },
      );
    },
  };
}

/** Quita las barras finales sin regex (evita backtracking superlineal). */
function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end -= 1;
  return value.slice(0, end);
}

/** Cliente tipado del BFF de CRM. */
export function createCrmClient(options: { baseUrl?: string; http?: HttpClient } = {}): CrmClient {
  const http =
    options.http ?? createFetchHttpClient({ baseUrl: options.baseUrl ?? DEFAULT_CRM_BASE_URL });
  const base = trimTrailingSlashes(http.baseUrl);
  const timeline = (path: string) => (id: string, cursor?: string) =>
    http.get<Page<Activity>>(`${path}/${id}/timeline`, { query: clean({ cursor, limit: 25 }) });

  return {
    baseUrl: http.baseUrl,
    dashboard: (pipelineId) => http.get<Dashboard>('/dashboard', { query: clean({ pipelineId }) }),
    companies: { ...resource<Company>(http, '/companies'), timeline: timeline('/companies') },
    contacts: {
      ...resource<Contact>(http, '/contacts'),
      timeline: timeline('/contacts'),
      async importCsv(file) {
        // El import es streaming `text/csv`; `http` sólo envía JSON, así que va por fetch con las mismas cookies/CSRF
        // (`__Host-<prefijo>_csrf` o `<prefijo>_csrf`, prefijo de `COOKIE_PREFIX`).
        const csrf = readCsrfToken();
        const response = await fetch(`${base}/contacts/import`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'text/csv',
            ...(csrf ? { [CSRF_HEADER]: csrf } : {}),
          },
          body: file,
        });
        const text = await response.text();
        if (!response.ok) {
          const { ProblemError, parseProblemDetails } = await import('@konnectere/contracts');
          const problem = parseProblemDetails(safeJson(text)) ?? {
            title: 'Error',
            status: response.status,
          };
          throw new ProblemError(problem);
        }
        return JSON.parse(text) as ImportReport;
      },
      exportUrl(query) {
        const qs = new URLSearchParams(
          Object.entries(clean(query)).map(([k, v]) => [k, String(v)] as [string, string]),
        ).toString();
        return `${base}/contacts/export${qs ? `?${qs}` : ''}`;
      },
    },
    deals: {
      ...resource<Deal>(http, '/deals'),
      board: (query) => http.get<Board>('/deals/board', { query: clean(query) }),
      moveStage: (id, version, stageId) =>
        http.patch<Deal>(`/deals/${id}/stage`, { stageId, version }),
    },
    activities: resource<Activity>(http, '/activities'),
    pipelines: {
      list: () => http.get<Pipeline[]>('/pipelines'),
      create: (input) => http.post<Pipeline>('/pipelines', input),
      update: (id, version, patch) =>
        http.patch<Pipeline>(`/pipelines/${id}`, { ...patch, version }),
      remove: async (id) => {
        await http.delete(`/pipelines/${id}`);
      },
      addStage: (id, input) => http.post<Pipeline>(`/pipelines/${id}/stages`, input),
      updateStage: (id, stageId, version, patch) =>
        http.patch<Pipeline>(`/pipelines/${id}/stages/${stageId}`, { ...patch, version }),
      removeStage: (id, stageId) => http.delete<Pipeline>(`/pipelines/${id}/stages/${stageId}`),
      reorder: (id, stageIds) => http.put<Pipeline>(`/pipelines/${id}/stages/order`, { stageIds }),
    },
    tags: {
      list: () => http.get<Tag[]>('/tags'),
      create: (name, color) => http.post<Tag>('/tags', { name, ...(color ? { color } : {}) }),
    },
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export type { Stage };
