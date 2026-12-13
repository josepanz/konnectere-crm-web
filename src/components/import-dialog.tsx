import { ProblemError } from '@konnectere/contracts';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type TFunction,
} from '@konnectere/ui';
import { useRef, useState } from 'react';
import { useCrm, useInvalidate } from '../api/hooks';
import type { ImportReport } from '../api/types';
import { useCrmT } from '../i18n/use-crm-t';

function importErrorMessage(error: unknown, t: TFunction): string {
  if (!(error instanceof ProblemError)) return t('common.unexpectedError');
  if (error.status === 413) return t('import.tooLarge');
  return error.problem.detail ?? error.problem.title;
}

function ErrorsTable({ errors }: { errors: ImportReport['errors'] }) {
  const t = useCrmT();
  return (
    <div className="max-h-64 overflow-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left">
          <tr>
            <th className="p-2">{t('import.row')}</th>
            <th className="p-2">{t('import.field')}</th>
            <th className="p-2">{t('import.message')}</th>
          </tr>
        </thead>
        <tbody>
          {errors.map((e) => (
            <tr key={`${e.row}-${e.message}`} className="border-t border-border">
              <td className="p-2">{e.row}</td>
              <td className="p-2">{e.field ?? '—'}</td>
              <td className="p-2">{e.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReportView({ report }: { report: ImportReport }) {
  const t = useCrmT();
  return (
    <div className="flex flex-col gap-3" data-testid="import-report">
      <Alert variant={report.failed > 0 ? 'warning' : 'success'}>
        <AlertTitle>
          {t('import.summary', {
            total: report.total,
            created: report.created,
            updated: report.updated,
            unchanged: report.unchanged,
          })}
        </AlertTitle>
        <AlertDescription>
          {report.failed === 0
            ? t('import.allValid')
            : t('import.failed', { count: report.failed })}
        </AlertDescription>
      </Alert>
      {report.errors.length > 0 ? <ErrorsTable errors={report.errors} /> : null}
      {report.errorsTruncated ? (
        <p className="text-sm text-muted-foreground">{t('import.truncated')}</p>
      ) : null}
    </div>
  );
}

/** Importa contactos desde un CSV y muestra el reporte con los errores por fila. */
export function ImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | undefined>();
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ImportReport | undefined>();
  const [error, setError] = useState<string | undefined>();

  const close = (next: boolean) => {
    if (!next) {
      setFile(undefined);
      setReport(undefined);
      setError(undefined);
    }
    onOpenChange(next);
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      setReport(await client.contacts.importCsv(file));
      await invalidate('contacts', 'companies');
    } catch (e) {
      setError(importErrorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('import.title')}</DialogTitle>
          <DialogDescription>{t('import.description')}</DialogDescription>
        </DialogHeader>
        {report ? (
          <ReportView report={report} />
        ) : (
          <div className="flex flex-col gap-3">
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <label className="flex flex-col gap-2 text-sm">
              {t('import.file')}
              <input
                ref={input}
                type="file"
                accept=".csv,text/csv"
                data-testid="import-file"
                onChange={(e) => setFile(e.target.files?.[0])}
              />
            </label>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {report ? t('common.close') : t('common.cancel')}
          </Button>
          {report ? null : (
            <Button onClick={() => void run()} disabled={!file} loading={busy}>
              {t('import.submit')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
