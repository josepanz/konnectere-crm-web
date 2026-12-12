import { usePermission } from '@konnectere/auth-web';
import {
  Button,
  ConfirmDialog,
  createDataTableColumns,
  PageHeader,
  type DataTableColumn,
} from '@konnectere/ui';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useCrm, useDebouncedValue, useEntityList, useInvalidate } from '../api/hooks';
import type { Contact } from '../api/types';
import { TagBadges } from '../components/bits';
import { EntityTable } from '../components/entity-table';
import { ContactFormSheet } from '../components/form-sheets';
import { ImportDialog } from '../components/import-dialog';
import { useMessages } from '../i18n/i18n';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Contact>();
const SORTABLE = ['name', 'createdAt', 'updatedAt'] as const;

export function ContactsPage() {
  const t = useMessages();
  const client = useCrm();
  const invalidate = useInvalidate();
  const canWrite = usePermission(PERM.contactsWrite);
  const canImport = usePermission(PERM.importWrite);
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [editing, setEditing] = useState<Contact | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState<Contact | undefined>();

  const list = useEntityList<Contact>({
    resource: 'contacts',
    filters: {},
    search: debounced,
    sortable: SORTABLE,
    fetcher: (params) => client.contacts.list(params),
  });

  const columns = useMemo<DataTableColumn<Contact>[]>(
    () =>
      col.columns([
        col.accessor('name', {
          id: 'name',
          header: t.contacts.fields.name,
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={crmPaths.contact(row.original.id)}
            >
              {row.original.name}
            </Link>
          ),
        }),
        col.accessor('email', {
          id: 'email',
          header: t.contacts.fields.email,
          enableSorting: false,
        }),
        col.accessor('phone', {
          id: 'phone',
          header: t.contacts.fields.phone,
          enableSorting: false,
        }),
        col.display({
          id: 'company',
          header: t.contacts.fields.company,
          cell: ({ row }) =>
            row.original.company ? (
              <Link className="hover:underline" to={crmPaths.company(row.original.company.id)}>
                {row.original.company.name}
              </Link>
            ) : null,
        }),
        col.display({
          id: 'tags',
          header: t.common.tags,
          cell: ({ row }) => <TagBadges tags={row.original.tags} />,
        }),
        col.display({
          id: 'actions',
          header: () => <span className="sr-only">{t.common.actions}</span>,
          cell: ({ row }) =>
            canWrite ? (
              <div className="flex justify-end gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${t.common.edit} ${row.original.name}`}
                  onClick={() => {
                    setEditing(row.original);
                    setFormOpen(true);
                  }}
                >
                  {t.common.edit}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`${t.common.delete} ${row.original.name}`}
                  onClick={() => setDeleting(row.original)}
                >
                  {t.common.delete}
                </Button>
              </div>
            ) : null,
        }),
      ]),
    [t, canWrite],
  );

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t.contacts.title}
        description={t.contacts.description}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <a href={client.contacts.exportUrl({ q: debounced })} download="contacts.csv">
                {t.contacts.export}
              </a>
            </Button>
            {canImport ? (
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                {t.contacts.import}
              </Button>
            ) : null}
            {canWrite ? (
              <Button
                onClick={() => {
                  setEditing(undefined);
                  setFormOpen(true);
                }}
              >
                {t.contacts.new}
              </Button>
            ) : null}
          </div>
        }
      />
      <EntityTable<Contact>
        columns={columns}
        list={list}
        search={search}
        onSearchChange={setSearch}
        label={t.contacts.title}
        emptyTitle={t.contacts.emptyTitle}
        emptyDescription={t.contacts.emptyDescription}
      />
      <ContactFormSheet open={formOpen} onOpenChange={setFormOpen} record={editing} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <ConfirmDialog
        open={deleting !== undefined}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title={t.common.confirmDeleteTitle}
        description={deleting ? t.common.confirmDelete(deleting.name) : ''}
        confirmLabel={t.common.delete}
        tone="destructive"
        onConfirm={async () => {
          if (deleting) {
            await client.contacts.remove(deleting.id).catch(() => undefined);
            await invalidate('contacts', 'deals', 'dashboard');
          }
          setDeleting(undefined);
        }}
      />
    </section>
  );
}
