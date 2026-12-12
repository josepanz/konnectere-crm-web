import { usePermission } from '@konnectere/auth-web';
import {
  Badge,
  Button,
  ConfirmDialog,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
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
import { ConflictDialog } from '../components/conflict-dialog';
import { EntityTable } from '../components/entity-table';
import { DealFormSheet } from '../components/form-sheets';
import { KanbanBoard } from '../components/kanban-board';
import { useMessages } from '../i18n/i18n';
import { formatDate, formatMoney } from '../lib/format';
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

export function DealsPage() {
  const t = useMessages();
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

  const board = useQuery({
    queryKey: crmKey('deals', 'board', { q: debounced }),
    queryFn: () => client.deals.board({ q: debounced || undefined }),
    retry: false,
  });

  const list = useEntityList<Deal>({
    resource: 'deals',
    filters: {},
    search: debounced,
    sortable: SORTABLE,
    fetcher: (params) => client.deals.list(params),
  });

  const edit = (deal?: Deal) => {
    setEditing(deal);
    setFormOpen(true);
  };

  const columns = useMemo<DataTableColumn<Deal>[]>(
    () =>
      col.columns([
        col.accessor('title', { id: 'title', header: t.deals.fields.title }),
        col.display({
          id: 'company',
          header: t.deals.fields.company,
          cell: ({ row }) =>
            row.original.company ? (
              <Link className="hover:underline" to={crmPaths.company(row.original.company.id)}>
                {row.original.company.name}
              </Link>
            ) : null,
        }),
        col.display({
          id: 'stage',
          header: t.deals.fields.stage,
          cell: ({ row }) => (
            <Badge
              variant={
                row.original.stage.kind === 'WON'
                  ? 'success'
                  : row.original.stage.kind === 'LOST'
                    ? 'destructive'
                    : 'secondary'
              }
            >
              {row.original.stage.name}
            </Badge>
          ),
        }),
        col.accessor('amount', {
          id: 'amount',
          header: t.deals.fields.amount,
          cell: ({ row }) => formatMoney(row.original.amount, row.original.currency),
        }),
        col.display({
          id: 'probability',
          header: t.deals.fields.probability,
          cell: ({ row }) => `${row.original.probability}%`,
        }),
        col.display({
          id: 'close',
          header: t.deals.fields.expectedCloseDate,
          cell: ({ row }) => formatDate(row.original.expectedCloseDate),
        }),
        col.display({
          id: 'actions',
          header: () => <span className="sr-only">{t.common.actions}</span>,
          cell: ({ row }) =>
            canWrite ? (
              <div className="flex justify-end gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${t.common.edit} ${row.original.title}`}
                  onClick={() => edit(row.original)}
                >
                  {t.common.edit}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${t.common.delete} ${row.original.title}`}
                  onClick={() => setDeleting(row.original)}
                >
                  {t.common.delete}
                </Button>
              </div>
            ) : null,
        }),
      ]),
    [t, canWrite],
  );

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t.deals.title}
        description={t.deals.description}
        actions={canWrite ? <Button onClick={() => edit(undefined)}>{t.deals.new}</Button> : null}
      />
      <Input
        type="search"
        aria-label={t.common.search}
        placeholder={t.common.search}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />
      <Tabs defaultValue="kanban">
        <TabsList>
          <TabsTrigger value="kanban">{t.deals.views.kanban}</TabsTrigger>
          <TabsTrigger value="table">{t.deals.views.table}</TabsTrigger>
        </TabsList>
        <TabsContent value="kanban" className="pt-4">
          {board.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : board.isError ? (
            <EmptyState
              title={t.deals.noPipelineTitle}
              description={t.deals.noPipelineDescription}
            />
          ) : board.data ? (
            <KanbanBoard
              board={board.data}
              canMove={canWrite}
              canEdit={canWrite}
              onMove={(deal, stageId) => move.mutate({ deal, stageId })}
              onEdit={edit}
            />
          ) : (
            <ErrorState title={t.common.loadError} />
          )}
        </TabsContent>
        <TabsContent value="table" className="pt-4">
          <EntityTable<Deal>
            columns={columns}
            list={list}
            search={search}
            onSearchChange={setSearch}
            label={t.deals.title}
            emptyTitle={t.deals.emptyTitle}
            emptyDescription={t.deals.emptyDescription}
          />
        </TabsContent>
      </Tabs>
      <DealFormSheet open={formOpen} onOpenChange={setFormOpen} record={editing} />
      <ConflictDialog open={conflict} onReload={() => setConflict(false)} />
      <ConfirmDialog
        open={deleting !== undefined}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title={t.common.confirmDeleteTitle}
        description={deleting ? t.common.confirmDelete(deleting.title) : ''}
        confirmLabel={t.common.delete}
        tone="destructive"
        onConfirm={async () => {
          if (deleting) {
            await client.deals.remove(deleting.id).catch(() => undefined);
            await invalidate('deals', 'dashboard');
          }
          setDeleting(undefined);
        }}
      />
    </section>
  );
}
