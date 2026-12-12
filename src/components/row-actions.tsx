import { Button, ConfirmDialog } from '@konnectere/ui';
import { useMessages } from '../i18n/i18n';

interface RowActionsProps {
  canWrite: boolean;
  /** Nombre del registro: se usa en las etiquetas accesibles. */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** Botones Editar/Eliminar de una fila de tabla (sólo con permiso de escritura). */
export function RowActions({ canWrite, name, onEdit, onDelete }: RowActionsProps) {
  const t = useMessages();
  if (!canWrite) return null;
  return (
    <div className="flex justify-end gap-1">
      <Button size="sm" variant="ghost" aria-label={`${t.common.edit} ${name}`} onClick={onEdit}>
        {t.common.edit}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label={`${t.common.delete} ${name}`}
        onClick={onDelete}
      >
        {t.common.delete}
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

/** Diálogo de confirmación de borrado compartido por las páginas de listado. */
export function DeleteConfirm<T>({ target, label, onClose, onDelete }: DeleteConfirmProps<T>) {
  const t = useMessages();
  return (
    <ConfirmDialog
      open={target !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title={t.common.confirmDeleteTitle}
      description={target ? t.common.confirmDelete(label(target)) : ''}
      confirmLabel={t.common.delete}
      tone="destructive"
      onConfirm={async () => {
        if (target) await onDelete(target);
        onClose();
      }}
    />
  );
}
