import { DataTable, type DataTableColumn } from '@konnectere/ui';
import type { ReactNode } from 'react';
import type { useEntityList } from '../api/hooks';
import { useCrmT } from '../i18n/use-crm-t';

export interface EntityTableProps<T extends { id: string }> {
  columns: DataTableColumn<T>[];
  list: ReturnType<typeof useEntityList<T>>;
  search: string;
  onSearchChange: (value: string) => void;
  label: string;
  toolbar?: ReactNode;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

/** `DataTable` en modo servidor (orden, búsqueda y paginación por cursor) con los estados vacío/error de la UI. */
export function EntityTable<T extends { id: string }>({
  columns,
  list,
  search,
  onSearchChange,
  label,
  toolbar,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: EntityTableProps<T>) {
  const t = useCrmT();
  return (
    <DataTable<T>
      aria-label={label}
      columns={columns}
      data={list.rows}
      getRowId={(row) => row.id}
      loading={list.query.isLoading}
      error={list.query.isError ? t('common.loadError') : undefined}
      onRetry={() => void list.query.refetch()}
      searchable
      searchPlaceholder={t('common.search')}
      searchValue={search}
      onSearchChange={onSearchChange}
      toolbar={toolbar}
      emptyTitle={emptyTitle}
      {...(emptyDescription ? { emptyDescription } : {})}
      {...(emptyAction ? { emptyAction } : {})}
      manualPagination
      manualSorting
      manualFiltering
      rowCount={list.rowCount}
      pagination={list.pager.pagination}
      onPaginationChange={list.pager.onPaginationChange}
      pageSizeOptions={[list.pager.pagination.pageSize]}
      sorting={list.sorting}
      onSortingChange={(updater) =>
        list.setSorting(typeof updater === 'function' ? updater(list.sorting) : updater)
      }
    />
  );
}
