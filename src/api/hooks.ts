import { ProblemError } from '@konnectere/contracts';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PaginationState, SortingState, Updater } from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getCrmClient } from './default-client';
import type { Page } from './types';

export const crmKey = (...parts: unknown[]) => ['crm', ...parts] as const;

/** `true` si el error es un 409 problem+json (otro usuario modificó el registro). */
export function isConflict(error: unknown): boolean {
  return error instanceof ProblemError && error.status === 409;
}

export function useCrm() {
  return getCrmClient();
}

export const PAGE_SIZE = 25;

interface PagerState {
  key: string;
  index: number;
  cursors: (string | undefined)[];
}

/**
 * Paginación por cursor sobre el `DataTable` de servidor: el BFF no devuelve totales, así que `rowCount` se
 * calcula para habilitar "siguiente" sólo cuando hay `nextCursor`. `resetKey` vuelve a la primera página.
 */
export function useCursorPager(resetKey: string) {
  const [state, setState] = useState<PagerState>({ key: resetKey, index: 0, cursors: [undefined] });
  const current: PagerState =
    state.key === resetKey ? state : { key: resetKey, index: 0, cursors: [undefined] };
  return {
    cursor: current.cursors[current.index],
    pagination: { pageIndex: current.index, pageSize: PAGE_SIZE } satisfies PaginationState,
    /** Va a `pageIndex`; para avanzar necesita el cursor de la página siguiente (`nextCursor` de la actual). */
    go(pageIndex: number, nextCursor: string | null | undefined) {
      setState((prev) => {
        const base: PagerState =
          prev.key === resetKey ? prev : { key: resetKey, index: 0, cursors: [undefined] };
        if (pageIndex > base.index) {
          if (!nextCursor) return base;
          const cursors = [...base.cursors];
          cursors[base.index + 1] = nextCursor;
          return { key: resetKey, index: base.index + 1, cursors };
        }
        return { ...base, index: Math.max(0, Math.min(pageIndex, base.cursors.length - 1)) };
      });
    },
    rowCount: (hasNext: boolean) => (current.index + (hasNext ? 2 : 1)) * PAGE_SIZE,
  };
}

/** Estado de `sorting` de TanStack -> parámetro `sort` del BFF (`campo` / `-campo`). */
export function sortParam(sorting: SortingState, allowed: readonly string[]): string | undefined {
  const first = sorting[0];
  if (!first || !allowed.includes(first.id)) return undefined;
  return `${first.desc ? '-' : ''}${first.id}`;
}

export interface EntityListOptions<T> {
  resource: string;
  filters: Record<string, string | number | boolean | undefined>;
  fetcher: (params: Record<string, string | number | boolean | undefined>) => Promise<Page<T>>;
  sortable: readonly string[];
  search: string;
}

/** Listado paginado/ordenable/filtrado en servidor para una tabla. */
export function useEntityList<T>({
  resource,
  filters,
  fetcher,
  sortable,
  search,
}: EntityListOptions<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const sort = sortParam(sorting, sortable);
  const filterKey = JSON.stringify([filters, search, sort]);
  const pager = useCursorPager(filterKey);
  const params = useMemo(
    () => ({ ...filters, q: search || undefined, sort, limit: PAGE_SIZE, cursor: pager.cursor }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filterKey, pager.cursor],
  );
  const query = useQuery({
    queryKey: crmKey(resource, 'list', params),
    queryFn: () => fetcher(params),
    placeholderData: keepPreviousData,
  });
  const nextCursor = query.data?.nextCursor;
  const onPaginationChange = (updater: Updater<PaginationState>) => {
    const next = typeof updater === 'function' ? updater(pager.pagination) : updater;
    pager.go(next.pageIndex, nextCursor);
  };
  return {
    query,
    sorting,
    setSorting,
    pager: { pagination: pager.pagination, onPaginationChange },
    rowCount: pager.rowCount(Boolean(nextCursor)),
    rows: query.data?.items ?? [],
  };
}

/** Invalida todo lo cacheado del CRM de un recurso (o de todo el CRM). */
export function useInvalidate() {
  const queryClient = useQueryClient();
  return useCallback(
    (...resources: string[]) =>
      Promise.all(
        (resources.length > 0 ? resources : [undefined]).map((resource) =>
          queryClient.invalidateQueries({ queryKey: resource ? crmKey(resource) : crmKey() }),
        ),
      ),
    [queryClient],
  );
}

export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function useTags() {
  return useQuery({ queryKey: crmKey('tags'), queryFn: () => getCrmClient().tags.list() });
}

export function usePipelines() {
  return useQuery({
    queryKey: crmKey('pipelines'),
    queryFn: () => getCrmClient().pipelines.list(),
  });
}
