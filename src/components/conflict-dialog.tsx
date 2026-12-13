import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@konnectere/ui';
import { useCrmT } from '../i18n/use-crm-t';

export interface ConflictDialogProps {
  open: boolean;
  /** Recarga el registro desde el servidor y descarta los cambios locales. */
  onReload: () => void;
}

/** 409: otro usuario modificó el registro (concurrencia optimista). La única salida es recargar. */
export function ConflictDialog({ open, onReload }: ConflictDialogProps) {
  const t = useCrmT();
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('conflict.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('conflict.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={onReload}>{t('conflict.reload')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
