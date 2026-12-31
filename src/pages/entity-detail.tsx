import { usePermission } from '@konnectere/auth-web';
import { ProblemError } from '@konnectere/contracts';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { crmKey, useCrm } from '../api/hooks';
import type { Activity, Deal, Page } from '../api/types';
import { ActivityList, useToggleActivity } from '../components/activity-list';
import { stageBadgeVariant } from '../components/bits';
import { ActivityFormSheet, DealFormSheet } from '../components/form-sheets';
import { useCrmT } from '../i18n/use-crm-t';
import { useFormat } from '../i18n/use-format';
import { PERM } from '../lib/permissions';

const isNotFound = (error: unknown): boolean =>
  error instanceof ProblemError && error.status === 404;

/**
 * Reintentos de la consulta de un registro: un 404 no se reintenta (no existe o, sin permisos `.read.all`, es de
 * otro usuario y el BFF lo oculta); cualquier otro error, hasta 3 veces.
 */
export const retryUnlessNotFound = (failureCount: number, error: unknown): boolean =>
  !isNotFound(error) && failureCount < 3;

export interface DetailShellProps {
  title: string;
  loading: boolean;
  /** Error de la consulta del registro (`null` si no hay). Un 404 se muestra como "no encontrado", sin reintento. */
  error: unknown;
  onRetry: () => void;
  breadcrumbs: { label: string; href?: string }[];
  actions: ReactNode;
  data: ReactNode;
  /** Filtro de deals y contexto de actividades del registro. */
  scope: { kind: 'company' | 'contact'; id: string };
}

type ScopeQueries = ReturnType<typeof useScopeQueries>;

function useScopeQueries(
  scope: DetailShellProps['scope'],
  canReadDeals: boolean,
  canReadActivities: boolean,
) {
  const client = useCrm();
  const idKey = scope.kind === 'company' ? 'companyId' : 'contactId';
  const deals = useQuery({
    queryKey: crmKey('deals', 'list', { [idKey]: scope.id }),
    enabled: canReadDeals,
    queryFn: () => client.deals.list({ [idKey]: scope.id, limit: 50 }),
  });
  const activities = useQuery({
    queryKey: crmKey('activities', 'list', { [idKey]: scope.id }),
    enabled: canReadActivities,
    queryFn: () => client.activities.list({ [idKey]: scope.id, limit: 50, system: false }),
  });
  const timeline = useQuery<Page<Activity>>({
    queryKey: crmKey('activities', 'timeline', scope),
    queryFn: () =>
      scope.kind === 'company'
        ? client.companies.timeline(scope.id)
        : client.contacts.timeline(scope.id),
  });
  return { deals, activities, timeline };
}

function NewButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div>
      <Button size="sm" onClick={onClick}>
        {label}
      </Button>
    </div>
  );
}

interface DetailTabsProps {
  data: ReactNode;
  queries: ScopeQueries;
  canDeal: boolean;
  canActivity: boolean;
  canReadDeals: boolean;
  canReadActivities: boolean;
  onNewDeal: () => void;
  onNewActivity: () => void;
  onToggle: (activity: Activity) => void;
}

function DetailTabs({
  data,
  queries,
  canDeal,
  canActivity,
  canReadDeals,
  canReadActivities,
  onNewDeal,
  onNewActivity,
  onToggle,
}: DetailTabsProps) {
  const t = useCrmT();
  const { deals, activities, timeline } = queries;
  return (
    <Tabs defaultValue="data">
      <TabsList>
        <TabsTrigger value="data">{t('detail.tabs.data')}</TabsTrigger>
        {canReadDeals ? <TabsTrigger value="deals">{t('detail.tabs.deals')}</TabsTrigger> : null}
        {canReadActivities ? (
          <TabsTrigger value="activities">{t('detail.tabs.activities')}</TabsTrigger>
        ) : null}
        <TabsTrigger value="timeline">{t('detail.tabs.timeline')}</TabsTrigger>
      </TabsList>
      <TabsContent value="data" className="pt-4">
        {data}
      </TabsContent>
      <TabsContent value="deals" className="flex flex-col gap-3 pt-4">
        {canDeal ? <NewButton label={t('deals.new')} onClick={onNewDeal} /> : null}
        <DealsSummary deals={deals.data?.items ?? []} />
      </TabsContent>
      <TabsContent value="activities" className="flex flex-col gap-3 pt-4">
        {canActivity ? <NewButton label={t('activities.new')} onClick={onNewActivity} /> : null}
        {activities.data && activities.data.items.length > 0 ? (
          <ActivityList items={activities.data.items} onToggle={onToggle} />
        ) : (
          <EmptyState title={t('activities.emptyTitle')} />
        )}
      </TabsContent>
      <TabsContent value="timeline" className="pt-4">
        {timeline.data && timeline.data.items.length > 0 ? (
          <ActivityList items={timeline.data.items} readOnly />
        ) : (
          <EmptyState title={t('detail.timelineEmpty')} />
        )}
      </TabsContent>
    </Tabs>
  );
}

/** Estructura de las pantallas de detalle: tabs de datos, deals, actividades y línea de tiempo. */
export function DetailShell({
  title,
  loading,
  error,
  onRetry,
  breadcrumbs,
  actions,
  data,
  scope,
}: DetailShellProps) {
  const t = useCrmT();
  const canDeal = usePermission(PERM.dealsWrite);
  const canActivity = usePermission(PERM.activitiesWrite);
  const canReadDeals = usePermission(PERM.dealsRead);
  const canReadActivities = usePermission(PERM.activitiesRead);
  const [dealOpen, setDealOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const { toggle, dialog } = useToggleActivity();
  const queries = useScopeQueries(scope, canReadDeals, canReadActivities);
  const relation = scope.kind === 'company' ? { companyId: scope.id } : { contactId: scope.id };

  if (isNotFound(error)) {
    return (
      <EmptyState title={t('common.notFoundTitle')} description={t('common.notFoundDescription')} />
    );
  }
  if (error) return <ErrorState title={t('common.loadError')} onRetry={onRetry} />;

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader title={loading ? '…' : title} breadcrumbs={breadcrumbs} actions={actions} />
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <DetailTabs
          data={data}
          queries={queries}
          canDeal={canDeal}
          canActivity={canActivity}
          canReadDeals={canReadDeals}
          canReadActivities={canReadActivities}
          onNewDeal={() => setDealOpen(true)}
          onNewActivity={() => setActivityOpen(true)}
          onToggle={(a) => void toggle(a)}
        />
      )}
      <DealFormSheet open={dealOpen} onOpenChange={setDealOpen} {...relation} />
      <ActivityFormSheet open={activityOpen} onOpenChange={setActivityOpen} context={relation} />
      {dialog}
    </section>
  );
}

function DealsSummary({ deals }: { deals: readonly Deal[] }) {
  const t = useCrmT();
  const fmt = useFormat();
  if (deals.length === 0)
    return <EmptyState title={t('deals.emptyTitle')} description={t('deals.emptyDescription')} />;
  return (
    <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
      {deals.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="font-medium">{d.title}</span>
          <span className="flex items-center gap-3 text-sm">
            <Badge variant={stageBadgeVariant(d.stage.kind)}>{d.stage.name}</Badge>
            <span>{fmt.money(d.amount, d.currency)}</span>
            <span className="text-muted-foreground">{fmt.date(d.expectedCloseDate)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children || '—'}</dd>
    </div>
  );
}
