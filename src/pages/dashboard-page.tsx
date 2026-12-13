import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { crmKey, useCrm } from '../api/hooks';
import { MoneyList } from '../components/bits';
import { FunnelChart } from '../components/funnel-chart';
import { useCrmT } from '../i18n/use-crm-t';
import { crmPaths } from '../lib/paths';

function Kpi({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl">{children}</CardTitle>
      </CardHeader>
    </Card>
  );
}

export function DashboardPage() {
  const t = useCrmT();
  const client = useCrm();
  const query = useQuery({ queryKey: crmKey('dashboard'), queryFn: () => client.dashboard() });
  const data = query.data;
  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('dashboard.title')}
        description={data?.pipeline ? data.pipeline.name : t('dashboard.description')}
      />
      {query.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : query.isError || !data ? (
        <ErrorState title={t('common.loadError')} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label={t('dashboard.openDeals')}>{data.openDeals}</Kpi>
            <Kpi label={t('dashboard.weighted')}>
              <MoneyList amounts={data.weighted} />
            </Kpi>
            <Kpi label={t('dashboard.wonThisMonth')}>
              <span className="flex flex-col">
                <span>{data.wonThisMonth.count}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  <MoneyList amounts={data.wonThisMonth.amounts} empty="" />
                </span>
              </span>
            </Kpi>
            <Kpi label={t('dashboard.overdue')}>
              <Link
                className={data.overdueActivities > 0 ? 'text-destructive hover:underline' : ''}
                to={crmPaths.activities}
              >
                {data.overdueActivities}
              </Link>
            </Kpi>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.funnel')}</CardTitle>
              <CardDescription>{t('dashboard.funnelDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              {data.stages.length === 0 ? (
                <EmptyState
                  title={t('deals.noPipelineTitle')}
                  description={t('deals.noPipelineDescription')}
                />
              ) : (
                <FunnelChart stages={data.stages} />
              )}
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
