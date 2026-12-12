import { usePermission } from '@konnectere/auth-web';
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
import { ActivityFormSheet, DealFormSheet } from '../components/form-sheets';
import { useMessages } from '../i18n/i18n';
import { formatDate, formatMoney } from '../lib/format';
import { PERM } from '../lib/permissions';

export interface DetailShellProps {
  title: string;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  breadcrumbs: { label: string; href?: string }[];
  actions: ReactNode;
  data: ReactNode;
  /** Filtro de deals y contexto de actividades del registro. */
  scope: { kind: 'company' | 'contact'; id: string };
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
  const t = useMessages();
  const client = useCrm();
  const canDeal = usePermission(PERM.dealsWrite);
  const canActivity = usePermission(PERM.activitiesWrite);
  const canReadDeals = usePermission(PERM.dealsRead);
  const canReadActivities = usePermission(PERM.activitiesRead);
  const [dealOpen, setDealOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const { toggle, dialog } = useToggleActivity();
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

  if (error) return <ErrorState title={t.common.loadError} onRetry={onRetry} />;

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader title={loading ? '…' : title} breadcrumbs={breadcrumbs} actions={actions} />
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <Tabs defaultValue="data">
          <TabsList>
            <TabsTrigger value="data">{t.detail.tabs.data}</TabsTrigger>
            {canReadDeals ? <TabsTrigger value="deals">{t.detail.tabs.deals}</TabsTrigger> : null}
            {canReadActivities ? (
              <TabsTrigger value="activities">{t.detail.tabs.activities}</TabsTrigger>
            ) : null}
            <TabsTrigger value="timeline">{t.detail.tabs.timeline}</TabsTrigger>
          </TabsList>
          <TabsContent value="data" className="pt-4">
            {data}
          </TabsContent>
          <TabsContent value="deals" className="flex flex-col gap-3 pt-4">
            {canDeal ? (
              <div>
                <Button size="sm" onClick={() => setDealOpen(true)}>
                  {t.deals.new}
                </Button>
              </div>
            ) : null}
            <DealsSummary deals={deals.data?.items ?? []} />
          </TabsContent>
          <TabsContent value="activities" className="flex flex-col gap-3 pt-4">
            {canActivity ? (
              <div>
                <Button size="sm" onClick={() => setActivityOpen(true)}>
                  {t.activities.new}
                </Button>
              </div>
            ) : null}
            {activities.data && activities.data.items.length > 0 ? (
              <ActivityList items={activities.data.items} onToggle={(a) => void toggle(a)} />
            ) : (
              <EmptyState title={t.activities.emptyTitle} />
            )}
          </TabsContent>
          <TabsContent value="timeline" className="pt-4">
            {timeline.data && timeline.data.items.length > 0 ? (
              <ActivityList items={timeline.data.items} readOnly />
            ) : (
              <EmptyState title={t.detail.timelineEmpty} />
            )}
          </TabsContent>
        </Tabs>
      )}
      <DealFormSheet
        open={dealOpen}
        onOpenChange={setDealOpen}
        {...(scope.kind === 'company' ? { companyId: scope.id } : { contactId: scope.id })}
      />
      <ActivityFormSheet
        open={activityOpen}
        onOpenChange={setActivityOpen}
        context={scope.kind === 'company' ? { companyId: scope.id } : { contactId: scope.id }}
      />
      {dialog}
    </section>
  );
}

function DealsSummary({ deals }: { deals: readonly Deal[] }) {
  const t = useMessages();
  if (deals.length === 0)
    return <EmptyState title={t.deals.emptyTitle} description={t.deals.emptyDescription} />;
  return (
    <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
      {deals.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <span className="font-medium">{d.title}</span>
          <span className="flex items-center gap-3 text-sm">
            <Badge
              variant={
                d.stage.kind === 'WON'
                  ? 'success'
                  : d.stage.kind === 'LOST'
                    ? 'destructive'
                    : 'secondary'
              }
            >
              {d.stage.name}
            </Badge>
            <span>{formatMoney(d.amount, d.currency)}</span>
            <span className="text-muted-foreground">{formatDate(d.expectedCloseDate)}</span>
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
