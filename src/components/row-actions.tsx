import { ProblemError } from '@konnectere/contracts';
import { Button, ConfirmDialog } from '@konnectere/ui';
import { useRef, useState } from 'react';
import { useCrmT } from '../i18n/use-crm-t';

interface RowActionsProps {
  canWrite: boolean;
  /** Nombre del registro: se usa en las etiquetas accesibles. */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** Botones Editar/Eliminar de una fila de tabla (sólo con permiso de escritura). */
export function RowActions({ canWrite, name, onEdit, onDelete }: RowActionsProps) {
  const t = useCrmT();
  if (!canWrite) return null;
  return (
    <div className="flex justify-end gap-1">
      <Button size="sm" variant="ghost" aria-label={`${t('common.edit')} ${name}`} onClick={onEdit}>
        {t('common.edit')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`${t('common.delete')} ${name}`}
        onClick={onDelete}
      >
        {t('common.delete')}
      </Button>
    </div>
  );
}

interface DeleteConfirmProps<T> {
  target: T | undefined;
  /** Texto con el que se nombra el registro en la confirmación. */
  label: (target: T) => string;
  onClose: () => void;
  /** Elimina el registro (y refresca las consultas afectadas). */
  onDelete: (target: T) => Promise<void>;
}

/**
 * Diálogo de confirmación de borrado compartido por las páginas de listado. Si el borrado falla el diálogo
 * queda abierto y muestra el motivo; un 404 (ya no existe) cuenta como borrado.
 */
export function DeleteConfirm<T>({ target, label, onClose, onDelete }: DeleteConfirmProps<T>) {
  const t = useCrmT();
  const [error, setError] = useState<string | undefined>();
  // `ConfirmDialog` pide cerrar apenas `onConfirm` resuelve; tras un fallo ese primer cierre se ignora.
  const failed = useRef(false);
  const close = () => {
    setError(undefined);
    onClose();
  };
  return (
    <ConfirmDialog
      open={target !== undefined}
      onOpenChange={(open) => {
        if (open) return;
        if (failed.current) failed.current = false;
        else close();
      }}
      title={t('common.confirmDeleteTitle')}
      description={
        target ? (
          <>
            {t('common.confirmDelete', { name: label(target) })}
            {error ? (
              <span role="alert" className="mt-2 block font-medium text-destructive">
                {error}
              </span>
            ) : null}
          </>
        ) : (
          ''
        )
      }
      confirmLabel={t('common.delete')}
      tone="destructive"
      onConfirm={async () => {
        setError(undefined);
        failed.current = false;
        if (!target) return;
        try {
          await onDelete(target);
        } catch (e) {
          if (!(e instanceof ProblemError && e.status === 404)) {
            failed.current = true;
            setError(
              e instanceof ProblemError
                ? (e.problem.detail ?? e.problem.title)
                : t('common.unexpectedError'),
            );
          }
        }
      }}
    />
  );
}
