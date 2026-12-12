import type { AuthSession } from '@konnectere/auth-web';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { Activity, Company, Contact, Deal, Pipeline, Stage, Tag } from '../api/types';

export const BASE = '/api/crm/v1';
export const AUTH_BASE = '/api/auth/v1';

const ALL = [
  'crm:companies.read',
  'crm:companies.write',
  'crm:contacts.read',
  'crm:contacts.write',
  'crm:deals.read',
  'crm:deals.write',
  'crm:activities.read',
  'crm:activities.write',
  'crm:pipelines.write',
  'crm:import.write',
] as const;

export const makeSession = (permissions: readonly string[] = ALL): AuthSession => ({
  userId: 'u-1',
  provider: 'local',
  authMethod: 'local',
  username: 'ana',
  displayName: 'Ana Prueba',
  roles: [],
  permissions: [...permissions] as AuthSession['permissions'],
  expiresAt: Date.now() + 30 * 60_000,
});

const ts = '2026-12-01T10:00:00.000Z';
const base = { createdAt: ts, updatedAt: ts, version: 1, ownerId: 'u-1' };

export const tag = (id: string, name: string): Tag => ({ id, name, color: null, createdAt: ts });

export const makeStages = (): Stage[] =>
  (
    [
      ['s1', 'Prospecto', 10, 'OPEN'],
      ['s2', 'Propuesta', 60, 'OPEN'],
      ['s3', 'Ganado', 100, 'WON'],
    ] as const
  ).map(([id, name, defaultProbability, kind], position) => ({
    id,
    pipelineId: 'p1',
    name,
    position,
    defaultProbability,
    kind,
    version: 1,
  }));

export const makeCompany = (n: number, patch: Partial<Company> = {}): Company => ({
  ...base,
  id: `c${n}`,
  name: `Empresa ${n}`,
  taxId: null,
  industry: n % 2 ? 'Tecnología' : null,
  size: n % 2 ? 'MEDIUM' : null,
  website: null,
  address: null,
  city: 'Asunción',
  country: 'PY',
  tags: [],
  ...patch,
});

export const makeContact = (n: number, patch: Partial<Contact> = {}): Contact => ({
  ...base,
  id: `k${n}`,
  name: `Contacto ${n}`,
  email: `contacto${n}@example.test`,
  phone: null,
  jobTitle: null,
  companyId: 'c1',
  company: { id: 'c1', name: 'Empresa 1' },
  tags: [],
  ...patch,
});

export const makeDeal = (n: number, stageIndex = 0, patch: Partial<Deal> = {}): Deal => {
  const stage = makeStages()[stageIndex] as Stage;
  return {
    ...base,
    id: `d${n}`,
    title: `Oportunidad ${n}`,
    amount: String(1000 * n),
    currency: 'USD',
    pipelineId: 'p1',
    stageId: stage.id,
    stage: { id: stage.id, name: stage.name, kind: stage.kind, position: stage.position },
    probability: stage.defaultProbability,
    expectedCloseDate: null,
    closedAt: null,
    companyId: 'c1',
    company: { id: 'c1', name: 'Empresa 1' },
    contactId: null,
    contact: null,
    tags: [],
    ...patch,
  };
};

export const makeActivity = (n: number, patch: Partial<Activity> = {}): Activity => ({
  ...base,
  id: `a${n}`,
  type: 'TASK',
  subject: `Actividad ${n}`,
  notes: null,
  dueAt: null,
  completedAt: null,
  system: false,
  companyId: null,
  company: null,
  contactId: null,
  contact: null,
  dealId: null,
  deal: null,
  ...patch,
});

export function problem(status: number, title: string, extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { type: 'about:blank', title, status, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Estado mutable del BFF simulado (sigue el contrato REAL de konnectere-crm-bff). */
export const db = {
  session: makeSession() as AuthSession | null,
  companies: [] as Company[],
  contacts: [] as Contact[],
  deals: [] as Deal[],
  activities: [] as Activity[],
  tags: [] as Tag[],
  pipelines: [] as Pipeline[],
  /** Fuerza un 409 en la próxima escritura de ese recurso (simula a otro usuario editando). */
  conflictOnce: new Set<string>(),
  /** Respuesta del import CSV. */
  importResponse: null as Response | null,
  calls: [] as string[],
  dashboard: null as Record<string, unknown> | null,
  dashboardStatus: 200,
};

export function resetDb(): void {
  db.session = makeSession();
  db.companies = [];
  db.contacts = [];
  db.deals = [];
  db.activities = [];
  db.tags = [];
  db.pipelines = [{ id: 'p1', name: 'Ventas', isDefault: true, version: 1, stages: makeStages() }];
  db.conflictOnce = new Set();
  db.importResponse = null;
  db.calls = [];
  db.dashboard = null;
  db.dashboardStatus = 200;
}
resetDb();

const PAGE = 25;

function paginate<T>(items: T[], url: URL) {
  const limit = Number(url.searchParams.get('limit') ?? PAGE);
  const start = Number(url.searchParams.get('cursor') ?? 0);
  const slice = items.slice(start, start + limit);
  return { items: slice, nextCursor: start + limit < items.length ? String(start + limit) : null };
}

function matches(text: string, q: string | null): boolean {
  return !q || text.toLowerCase().includes(q.toLowerCase());
}

type Row = { id: string; version: number };

/** PATCH/DELETE genérico con control de versión (409 si no coincide o si se forzó el conflicto). */
function writable<T extends Row>(resource: string, rows: () => T[]) {
  return {
    patch: http.patch(`${BASE}/${resource}/:id`, async ({ params, request }) => {
      db.calls.push(`PATCH ${resource}/${String(params['id'])}`);
      const body = (await request.json()) as Record<string, unknown>;
      const row = rows().find((r) => r.id === params['id']);
      if (!row) return problem(404, 'No encontrado');
      if (db.conflictOnce.delete(resource) || body['version'] !== row.version)
        return problem(409, 'Conflicto');
      const { version: _v, completed, ...rest } = body;
      Object.assign(row, rest, { version: row.version + 1 });
      if (completed !== undefined) {
        Object.assign(row, { completedAt: completed ? new Date().toISOString() : null });
      }
      return HttpResponse.json(row);
    }),
    del: http.delete(`${BASE}/${resource}/:id`, ({ params }) => {
      db.calls.push(`DELETE ${resource}/${String(params['id'])}`);
      const list = rows();
      const index = list.findIndex((r) => r.id === params['id']);
      if (index < 0) return problem(404, 'No encontrado');
      list.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  };
}

const companiesW = writable<Company>('companies', () => db.companies);
const contactsW = writable<Contact>('contacts', () => db.contacts);
const dealsW = writable<Deal>('deals', () => db.deals);
const activitiesW = writable<Activity>('activities', () => db.activities);

let seq = 1000;

function matchesDueRange(a: Activity, params: URLSearchParams): boolean {
  const dueFrom = params.get('dueFrom');
  const dueTo = params.get('dueTo');
  if (dueFrom && !(a.dueAt && a.dueAt >= dueFrom)) return false;
  return !(dueTo && !(a.dueAt && a.dueAt <= dueTo));
}

function matchesCompletion(a: Activity, params: URLSearchParams, now: number): boolean {
  const completed = params.get('completed');
  const overdue = a.completedAt === null && a.dueAt && new Date(a.dueAt).getTime() < now;
  if (params.get('overdue') === 'true' && !overdue) return false;
  if (completed === 'true' && a.completedAt === null) return false;
  return !(completed === 'false' && a.completedAt !== null);
}

function matchesActivityFilters(a: Activity, params: URLSearchParams, now: number): boolean {
  if (!matchesCompletion(a, params, now)) return false;
  if (params.get('system') === 'false' && a.system) return false;
  if (!matchesDueRange(a, params)) return false;
  const filters = ['companyId', 'contactId', 'dealId'] as const;
  return filters.every((f) => !params.get(f) || a[f] === params.get(f));
}

export const handlers = [
  http.get(`${AUTH_BASE}/session`, () =>
    db.session ? HttpResponse.json(db.session) : problem(401, 'No autenticado'),
  ),

  http.get(`${BASE}/dashboard`, () => {
    if (db.dashboardStatus !== 200) return problem(db.dashboardStatus, 'Error');
    return HttpResponse.json(db.dashboard);
  }),

  http.get(`${BASE}/tags`, () => HttpResponse.json(db.tags)),
  http.post(`${BASE}/tags`, async ({ request }) => {
    const body = (await request.json()) as { name: string };
    const created = tag(`t${++seq}`, body.name);
    db.tags.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),

  http.get(`${BASE}/companies`, ({ request }) => {
    const url = new URL(request.url);
    db.calls.push(`GET companies${url.search}`);
    const size = url.searchParams.get('size');
    let rows = db.companies.filter(
      (c) => matches(c.name, url.searchParams.get('q')) && (!size || c.size === size),
    );
    const sort = url.searchParams.get('sort');
    if (sort) {
      const dir = sort.startsWith('-') ? -1 : 1;
      rows = [...rows].sort((a, b) => a.name.localeCompare(b.name) * dir);
    }
    return HttpResponse.json(paginate(rows, url));
  }),
  http.get(`${BASE}/companies/:id/timeline`, ({ params }) =>
    HttpResponse.json({
      items: db.activities.filter((a) => a.companyId === params['id']),
      nextCursor: null,
    }),
  ),
  http.get(`${BASE}/companies/:id`, ({ params }) => {
    const row = db.companies.find((c) => c.id === params['id']);
    return row ? HttpResponse.json(row) : problem(404, 'No encontrado');
  }),
  http.post(`${BASE}/companies`, async ({ request }) => {
    db.calls.push('POST companies');
    const body = (await request.json()) as Partial<Company>;
    const created = makeCompany(++seq, { ...body, tags: [] });
    db.companies.unshift(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  companiesW.patch,
  companiesW.del,

  http.get(
    `${BASE}/contacts/export`,
    () => new HttpResponse('name,email\r\n', { headers: { 'Content-Type': 'text/csv' } }),
  ),
  http.post(`${BASE}/contacts/import`, async ({ request }) => {
    db.calls.push(`IMPORT ${request.headers.get('content-type') ?? ''} ${await request.text()}`);
    return (
      db.importResponse ??
      HttpResponse.json({
        total: 0,
        created: 0,
        updated: 0,
        unchanged: 0,
        failed: 0,
        errors: [],
        errorsTruncated: false,
      })
    );
  }),
  http.get(`${BASE}/contacts/:id/timeline`, ({ params }) =>
    HttpResponse.json({
      items: db.activities.filter((a) => a.contactId === params['id']),
      nextCursor: null,
    }),
  ),
  http.get(`${BASE}/contacts`, ({ request }) => {
    const url = new URL(request.url);
    const rows = db.contacts.filter(
      (c) =>
        matches(c.name, url.searchParams.get('q')) &&
        (!url.searchParams.get('companyId') || c.companyId === url.searchParams.get('companyId')),
    );
    return HttpResponse.json(paginate(rows, url));
  }),
  http.get(`${BASE}/contacts/:id`, ({ params }) => {
    const row = db.contacts.find((c) => c.id === params['id']);
    return row ? HttpResponse.json(row) : problem(404, 'No encontrado');
  }),
  http.post(`${BASE}/contacts`, async ({ request }) => {
    const body = (await request.json()) as Partial<Contact>;
    const created = makeContact(++seq, { ...body, company: null, tags: [] });
    db.contacts.unshift(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  contactsW.patch,
  contactsW.del,

  http.get(`${BASE}/pipelines`, () => HttpResponse.json(db.pipelines)),
  http.post(`${BASE}/pipelines`, async ({ request }) => {
    const body = (await request.json()) as { name: string };
    db.calls.push(`POST pipelines ${body.name}`);
    db.pipelines.push({
      id: `p${++seq}`,
      name: body.name,
      isDefault: false,
      version: 1,
      stages: [],
    });
    return HttpResponse.json(db.pipelines.at(-1), { status: 201 });
  }),
  http.put(`${BASE}/pipelines/:id/stages/order`, async ({ params, request }) => {
    const { stageIds } = (await request.json()) as { stageIds: string[] };
    db.calls.push(`PUT order ${stageIds.join(',')}`);
    const pipeline = db.pipelines.find((p) => p.id === params['id']);
    if (!pipeline) return problem(404, 'No encontrado');
    pipeline.stages = stageIds.map((id, position) => ({
      ...(pipeline.stages.find((s) => s.id === id) as Stage),
      position,
    }));
    return HttpResponse.json(pipeline);
  }),
  http.post(`${BASE}/pipelines/:id/stages`, async ({ params, request }) => {
    const body = (await request.json()) as Partial<Stage>;
    const pipeline = db.pipelines.find((p) => p.id === params['id']);
    if (!pipeline) return problem(404, 'No encontrado');
    pipeline.stages.push({
      id: `s${++seq}`,
      pipelineId: pipeline.id,
      position: pipeline.stages.length,
      version: 1,
      name: '',
      defaultProbability: 0,
      kind: 'OPEN',
      ...body,
    });
    return HttpResponse.json(pipeline, { status: 201 });
  }),
  http.patch(`${BASE}/pipelines/:id/stages/:stageId`, async ({ params, request }) => {
    const body = (await request.json()) as Partial<Stage>;
    const pipeline = db.pipelines.find((p) => p.id === params['id']);
    const stage = pipeline?.stages.find((s) => s.id === params['stageId']);
    if (!pipeline || !stage) return problem(404, 'No encontrado');
    if (db.conflictOnce.delete('stages') || body.version !== stage.version)
      return problem(409, 'Conflicto');
    Object.assign(stage, body, { version: stage.version + 1 });
    return HttpResponse.json(pipeline);
  }),
  http.delete(`${BASE}/pipelines/:id/stages/:stageId`, ({ params }) => {
    const pipeline = db.pipelines.find((p) => p.id === params['id']);
    if (!pipeline) return problem(404, 'No encontrado');
    if (db.deals.some((d) => d.stageId === params['stageId'])) {
      return problem(409, 'Conflicto', {
        detail: 'La etapa tiene deals; muévalos antes de eliminarla',
      });
    }
    pipeline.stages = pipeline.stages.filter((s) => s.id !== params['stageId']);
    return HttpResponse.json(pipeline);
  }),
  http.patch(`${BASE}/pipelines/:id`, async ({ params, request }) => {
    const body = (await request.json()) as { isDefault?: boolean; name?: string };
    db.calls.push(`PATCH pipelines ${JSON.stringify(body)}`);
    const pipeline = db.pipelines.find((p) => p.id === params['id']);
    if (!pipeline) return problem(404, 'No encontrado');
    if (body.isDefault) db.pipelines.forEach((p) => (p.isDefault = p.id === pipeline.id));
    return HttpResponse.json(pipeline);
  }),

  http.get(`${BASE}/deals/board`, ({ request }) => {
    const pipeline = db.pipelines[0];
    if (!pipeline) return problem(404, 'No hay pipelines configurados');
    const q = new URL(request.url).searchParams.get('q');
    return HttpResponse.json({
      pipeline: { id: pipeline.id, name: pipeline.name },
      columns: pipeline.stages.map((stage) => {
        const deals = db.deals.filter((d) => d.stageId === stage.id && matches(d.title, q));
        return { stage, count: deals.length, deals };
      }),
    });
  }),
  http.patch(`${BASE}/deals/:id/stage`, async ({ params, request }) => {
    const body = (await request.json()) as { stageId: string; version: number };
    db.calls.push(`MOVE ${String(params['id'])} -> ${body.stageId} v${body.version}`);
    const deal = db.deals.find((d) => d.id === params['id']);
    if (!deal) return problem(404, 'No encontrado');
    if (db.conflictOnce.delete('deals') || body.version !== deal.version)
      return problem(409, 'Conflicto');
    const stage = (db.pipelines[0]?.stages ?? []).find((s) => s.id === body.stageId);
    if (!stage) return problem(422, 'Etapa inválida');
    db.activities.unshift(
      makeActivity(++seq, {
        system: true,
        subject: `Etapa: ${deal.stage.name} → ${stage.name}`,
        dealId: deal.id,
        completedAt: ts,
      }),
    );
    Object.assign(deal, {
      stageId: stage.id,
      stage: { id: stage.id, name: stage.name, kind: stage.kind, position: stage.position },
      probability: stage.defaultProbability,
      version: deal.version + 1,
    });
    return HttpResponse.json(deal);
  }),
  http.get(`${BASE}/deals`, ({ request }) => {
    const url = new URL(request.url);
    const company = url.searchParams.get('companyId');
    const contact = url.searchParams.get('contactId');
    const rows = db.deals.filter(
      (d) =>
        matches(d.title, url.searchParams.get('q')) &&
        (!company || d.companyId === company) &&
        (!contact || d.contactId === contact),
    );
    return HttpResponse.json(paginate(rows, url));
  }),
  http.get(`${BASE}/deals/:id`, ({ params }) => {
    const row = db.deals.find((d) => d.id === params['id']);
    return row ? HttpResponse.json(row) : problem(404, 'No encontrado');
  }),
  http.post(`${BASE}/deals`, async ({ request }) => {
    const body = (await request.json()) as Partial<Deal>;
    db.calls.push(`POST deals ${JSON.stringify(body)}`);
    const created = makeDeal(++seq, 0, { ...body, company: null, contact: null, tags: [] });
    db.deals.unshift(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  dealsW.patch,
  dealsW.del,

  http.get(`${BASE}/activities`, ({ request }) => {
    const url = new URL(request.url);
    db.calls.push(`GET activities${url.search}`);
    const now = Date.now();
    let rows = db.activities.filter((a) => matchesActivityFilters(a, url.searchParams, now));
    if (url.searchParams.get('sort') === 'dueAt')
      rows = [...rows].sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
    return HttpResponse.json(paginate(rows, url));
  }),
  http.get(`${BASE}/activities/:id`, ({ params }) => {
    const row = db.activities.find((a) => a.id === params['id']);
    return row ? HttpResponse.json(row) : problem(404, 'No encontrado');
  }),
  http.post(`${BASE}/activities`, async ({ request }) => {
    const body = (await request.json()) as Partial<Activity>;
    db.calls.push(`POST activities ${JSON.stringify(body)}`);
    const created = makeActivity(++seq, { ...body, company: null, contact: null, deal: null });
    db.activities.unshift(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  activitiesW.patch,
  activitiesW.del,
];

export const server = setupServer(...handlers);
