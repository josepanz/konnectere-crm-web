import { usePermission } from '@konnectere/auth-web';
import { ProblemError } from '@konnectere/contracts';
import { Badge, Checkbox } from '@konnectere/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { isConflict, useCrm, useInvalidate } from '../api/hooks';
import type { Activity } from '../api/types';
import { useCrmT } from '../i18n/use-crm-t';
import { useFormat } from '../i18n/use-format';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { ConflictDialog } from './conflict-dialog';

/**
 * Completar/reabrir una actividad inline: un 409 muestra el diálogo de conflicto y recarga; cualquier otro
 * error se captura y se muestra en `dialog` (nunca rechaza, los llamadores usan `void toggle(a)`).
 */
export function useToggleActivity() {
  const client = useCrm();
  const invalidate = useInvalidate();
  const t = useCrmT();
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const toggle = async (activity: Activity) => {
    setError(undefined);
    try {
      await client.activities.update(activity.id, activity.version, {
        completed: activity.completedAt === null,
      });
      await invalidate('activities', 'dashboard', 'companies', 'contacts');
    } catch (error) {
      if (isConflict(error)) setConflict(true);
      else
        setError(
          error instanceof ProblemError
            ? (error.problem.detail ?? error.problem.title)
            : t('common.unexpectedError'),
        );
    }
  };
  const dialog = (
    <>
      <ConflictDialog
        open={conflict}
        onReload={() => {
          setConflict(false);
          void invalidate('activities');
        }}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
  return { toggle, dialog };
}

export interface ActivityListProps {
  items: readonly Activity[];
  /** `true` en las líneas de tiempo: muestra también las actividades automáticas y no permite completar. */
  readOnly?: boolean;
  onToggle?: (activity: Activity) => void;
}

export function ActivityList({ items, readOnly = false, onToggle }: ActivityListProps) {
  const t = useCrmT();
  const fmt = useFormat();
  const canWrite = usePermission(PERM.activitiesWrite);
  const [now] = useState(() => Date.now());
  return (
    <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
      {items.map((a) => {
        const done = a.completedAt !== null;
        const overdue = !done && a.dueAt !== null && new Date(a.dueAt).getTime() < now;
        return (
          <li key={a.id} className="flex items-start gap-3 p-3">
            {readOnly || a.system ? (
              <span aria-hidden className="mt-1 size-4" />
            ) : (
              <Checkbox
                checked={done}
                disabled={!canWrite}
                aria-label={t('activities.complete', { subject: a.subject })}
                onCheckedChange={() => onToggle?.(a)}
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className={done ? 'text-muted-foreground line-through' : 'font-medium'}>
                {a.subject}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">{t(`activities.types.${a.type}`)}</Badge>
                {a.system ? <Badge variant="secondary">{t('activities.system')}</Badge> : null}
                {a.dueAt ? (
                  <span className={overdue ? 'text-destructive' : undefined}>
                    {overdue ? `${t('activities.overdue')}: ` : ''}
                    {fmt.dateTime(a.dueAt)}
                  </span>
                ) : null}
                {a.deal ? <span>{a.deal.title}</span> : null}
                {a.contact ? (
                  <Link className="hover:underline" to={crmPaths.contact(a.contact.id)}>
                    {a.contact.name}
                  </Link>
                ) : null}
                {a.company ? (
                  <Link className="hover:underline" to={crmPaths.company(a.company.id)}>
                    {a.company.name}
                  </Link>
                ) : null}
              </span>
              {a.notes ? <span className="text-sm">{a.notes}</span> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
