import { usePermission } from '@konnectere/auth-web';
import { ProblemError } from '@konnectere/contracts';
import {
  Badge,
  Button,
  createDataTableColumns,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type DataTableColumn,
} from '@konnectere/ui';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  crmKey,
  isConflict,
  useCrm,
  useDebouncedValue,
  useEntityList,
  useInvalidate,
} from '../api/hooks';
import type { Board, Deal } from '../api/types';
import { stageBadgeVariant } from '../components/bits';
import { ConflictDialog } from '../components/conflict-dialog';
import { EntityTable } from '../components/entity-table';
import { DealFormSheet } from '../components/form-sheets';
import { DeleteConfirm, RowActions } from '../components/row-actions';
import { KanbanBoard } from '../components/kanban-board';
import { useCrmT } from '../i18n/use-crm-t';
import { useFormat } from '../i18n/use-format';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Deal>();
const SORTABLE = ['title', 'amount', 'createdAt', 'updatedAt'] as const;

/** Mueve el deal de etapa con actualización optimista; ante 409 recarga el tablero y avisa. */
function useMoveDeal(onConflict: () => void) {
  const client = useCrm();
  const queryClient = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ deal, stageId }: { deal: Deal; stageId: string }) =>
      client.deals.moveStage(deal.id, deal.version, stageId),
    onMutate: async ({ deal, stageId }) => {
      await queryClient.cancelQueries({ queryKey: crmKey('deals', 'board') });
      const snapshots = queryClient.getQueriesData<Board>({ queryKey: crmKey('deals', 'board') });
      queryClient.setQueriesData<Board>({ queryKey: crmKey('deals', 'board') }, (board) =>
        board
          ? {
              ...board,
              columns: board.columns.map((c) => {
                if (c.stage.id === deal.stageId) {
                  return {
                    ...c,
                    count: c.count - 1,
                    deals: c.deals.filter((d) => d.id !== deal.id),
                  };
                }
                if (c.stage.id === stageId) {
                  return { ...c, count: c.count + 1, deals: [{ ...deal, stageId }, ...c.deals] };
                }
                return c;
              }),
            }
          : board,
      );
      return { snapshots };
    },
    onError: (error, _vars, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data));
      if (isConflict(error)) onConflict();
    },
    onSettled: () => invalidate('deals', 'dashboard', 'activities'),
  });
}

interface ColumnActions {
  canWrite: boolean;
  onEdit: (deal: Deal) => void;
  onDelete: (deal: Deal) => void;
}

function useDealColumns({ canWrite, onEdit, onDelete }: ColumnActions) {
  const t = useCrmT();
  const fmt = useFormat();
  return useMemo<DataTableColumn<Deal>[]>(
    () =>
      col.columns([
        col.accessor('title', { id: 'title', header: t('deals.fields.title') }),
        col.display({
          id: 'company',
          header: t('deals.fields.company'),
          cell: ({ row }) =>
            row.original.company ? (
              <Link className="hover:underline" to={crmPaths.company(row.original.company.id)}>
                {row.original.company.name}
              </Link>
            ) : null,
        }),
        col.display({
          id: 'stage',
          header: t('deals.fields.stage'),
          cell: ({ row }) => (
            <Badge variant={stageBadgeVariant(row.original.stage.kind)}>
              {row.original.stage.name}
            </Badge>
          ),
        }),
        col.accessor('amount', {
          id: 'amount',
          header: t('deals.fields.amount'),
          cell: ({ row }) => fmt.money(row.original.amount, row.original.currency),
        }),
        col.display({
          id: 'probability',
          header: t('deals.fields.probability'),
          cell: ({ row }) => `${row.original.probability}%`,
        }),
        col.display({
          id: 'close',
          header: t('deals.fields.expectedCloseDate'),
          cell: ({ row }) => fmt.date(row.original.expectedCloseDate),
        }),
        col.display({
          id: 'actions',
          header: () => <span className="sr-only">{t('common.actions')}</span>,
          cell: ({ row }) => (
            <RowActions
              canWrite={canWrite}
              name={row.original.title}
              onEdit={() => onEdit(row.original)}
              onDelete={() => onDelete(row.original)}
            />
          ),
        }),
      ]),
    [t, fmt, canWrite, onEdit, onDelete],
  );
}

interface BoardViewProps {
  board: UseQueryResult<Board>;
  canWrite: boolean;
  onMove: (deal: Deal, stageId: string) => void;
  onEdit: (deal: Deal) => void;
}

function BoardView({ board, canWrite, onMove, onEdit }: BoardViewProps) {
  const t = useCrmT();
  if (board.isLoading) return <Skeleton className="h-64 w-full" />;
  // 404 = el BFF no tiene pipelines; cualquier otro error (403, 5xx, red) es una falla de carga.
  if (board.error instanceof ProblemError && board.error.status === 404) {
    return (
      <EmptyState
        title={t('deals.noPipelineTitle')}
        description={t('deals.noPipelineDescription')}
      />
    );
  }
  if (board.isError || !board.data) {
    return (
      <ErrorState
        title={t('common.loadError')}
        onRetry={() => void board.refetch()}
        retryLabel={t('common.retry')}
      />
    );
  }
  return (
    <KanbanBoard
      board={board.data}
      canMove={canWrite}
      canEdit={canWrite}
      onMove={onMove}
      onEdit={onEdit}
    />
  );
}

function useDealsBoard(q: string) {
  const client = useCrm();
  return useQuery({
    queryKey: crmKey('deals', 'board', { q }),
    queryFn: () => client.deals.board({ q: q || undefined }),
    retry: false,
  });
}

export function DealsPage() {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  const canWrite = usePermission(PERM.dealsWrite);
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [editing, setEditing] = useState<Deal | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Deal | undefined>();
  const [conflict, setConflict] = useState(false);
  const move = useMoveDeal(() => setConflict(true));
  const board = useDealsBoard(debounced);
  const list = useEntityList<Deal>({
    resource: 'deals',
    filters: {},
    search: debounced,
    sortable: SORTABLE,
    fetcher: (params) => client.deals.list(params),
  });

  const edit = useCallback((deal?: Deal) => {
    setEditing(deal);
    setFormOpen(true);
  }, []);
  const columns = useDealColumns({ canWrite, onEdit: edit, onDelete: setDeleting });
  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('deals.title')}
        description={t('deals.description')}
        actions={canWrite ? <Button onClick={() => edit()}>{t('deals.new')}</Button> : null}
      />
      <Input
        type="search"
        aria-label={t('common.search')}
        placeholder={t('common.search')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />
      <Tabs defaultValue="kanban">
        <TabsList>
          <TabsTrigger value="kanban">{t('deals.views.kanban')}</TabsTrigger>
          <TabsTrigger value="table">{t('deals.views.table')}</TabsTrigger>
        </TabsList>
        <TabsContent value="kanban" className="pt-4">
          <BoardView
            board={board}
            canWrite={canWrite}
            onMove={(deal, stageId) => move.mutate({ deal, stageId })}
            onEdit={edit}
          />
        </TabsContent>
        <TabsContent value="table" className="pt-4">
          <EntityTable<Deal>
            columns={columns}
            list={list}
            search={search}
            onSearchChange={setSearch}
            label={t('deals.title')}
            emptyTitle={t('deals.emptyTitle')}
            emptyDescription={t('deals.emptyDescription')}
          />
        </TabsContent>
      </Tabs>
      <DealFormSheet open={formOpen} onOpenChange={setFormOpen} record={editing} />
      <ConflictDialog open={conflict} onReload={() => setConflict(false)} />
      <DeleteConfirm
        target={deleting}
        label={(deal) => deal.title}
        onClose={() => setDeleting(undefined)}
        onDelete={async (deal) => {
          await client.deals.remove(deal.id, deal.version);
          await invalidate('deals', 'dashboard');
        }}
      />
    </section>
  );
}
