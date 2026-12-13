import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@konnectere/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { crmKey, useCrm } from '../api/hooks';
import { ActivityList, useToggleActivity } from '../components/activity-list';
import { ActivityFormSheet } from '../components/form-sheets';
import { useCrmT } from '../i18n/use-crm-t';
import { dayBounds } from '../lib/format';
import { PERM } from '../lib/permissions';

type View = 'pending' | 'overdue' | 'today' | 'upcoming' | 'done';
const VIEWS: readonly View[] = ['pending', 'overdue', 'today', 'upcoming', 'done'];

function filtersFor(view: View): Record<string, string | boolean | number> {
  const { start, end } = dayBounds();
  switch (view) {
    case 'overdue':
      return { overdue: true, sort: 'dueAt' };
    case 'today':
      return { completed: false, dueFrom: start, dueTo: end, sort: 'dueAt' };
    case 'upcoming':
      return { completed: false, dueFrom: end, sort: 'dueAt' };
    case 'done':
      return { completed: true, system: false };
    default:
      return { completed: false, system: false };
  }
}

export function ActivitiesPage() {
  const t = useCrmT();
  const client = useCrm();
  const canWrite = usePermission(PERM.activitiesWrite);
  const [view, setView] = useState<View>('pending');
  const [formOpen, setFormOpen] = useState(false);
  const { toggle, dialog } = useToggleActivity();

  const query = useInfiniteQuery({
    queryKey: crmKey('activities', 'list', 'page', view),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      client.activities.list({ ...filtersFor(view), limit: 25, cursor: pageParam }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('activities.title')}
        description={t('activities.description')}
        actions={
          canWrite ? <Button onClick={() => setFormOpen(true)}>{t('activities.new')}</Button> : null
        }
      />
      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <TabsList>
          {VIEWS.map((v) => (
            <TabsTrigger key={v} value={v}>
              {t(`activities.views.${v}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {query.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : query.isError ? (
        <ErrorState title={t('common.loadError')} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('activities.emptyTitle')}
          description={t('activities.emptyDescription')}
        />
      ) : (
        <ActivityList items={items} onToggle={(a) => void toggle(a)} />
      )}
      {query.hasNextPage ? (
        <div>
          <Button
            variant="outline"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t('common.loadMore')}
          </Button>
        </div>
      ) : null}
      <ActivityFormSheet open={formOpen} onOpenChange={setFormOpen} />
      {dialog}
    </section>
  );
}
