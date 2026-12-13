import type { DashboardStage } from '../api/types';
import { useCrmT } from '../i18n/use-crm-t';
import { MoneyList } from './bits';

/**
 * Embudo del pipeline: una barra por etapa proporcional a la cantidad de deals. Sin librería de gráficos: usa
 * únicamente tokens de la UI (`bg-primary`, `bg-muted`...) para respetar marca y modo oscuro.
 */
export function FunnelChart({ stages }: { stages: readonly DashboardStage[] }) {
  const t = useCrmT();
  const max = Math.max(1, ...stages.map((s) => s.count));
  return (
    <ol aria-label={t('dashboard.funnel')} className="flex flex-col gap-2">
      {stages.map((stage) => {
        const width = stage.count === 0 ? 0 : Math.max(4, Math.round((stage.count / max) * 100));
        const tone =
          stage.kind === 'WON'
            ? 'bg-success'
            : stage.kind === 'LOST'
              ? 'bg-destructive'
              : 'bg-primary';
        return (
          <li
            key={stage.id}
            className="grid grid-cols-[8rem_1fr_auto] items-center gap-3 text-sm"
            data-testid={`funnel-${stage.id}`}
          >
            <span className="truncate font-medium">{stage.name}</span>
            <span className="h-6 rounded bg-muted" aria-hidden>
              <span className={`block h-full rounded ${tone}`} style={{ width: `${width}%` }} />
            </span>
            <span className="flex min-w-24 items-center justify-end gap-3 text-right">
              <span aria-label={t('dashboard.dealsCount', { count: stage.count })}>
                {stage.count}
              </span>
              <span className="text-xs text-muted-foreground">
                <MoneyList amounts={stage.amounts} empty="" />
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
