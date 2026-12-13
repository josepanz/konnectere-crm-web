import { usePermission } from '@konnectere/auth-web';
import { Button, createDataTableColumns, PageHeader, type DataTableColumn } from '@konnectere/ui';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useCrm, useDebouncedValue, useEntityList, useInvalidate } from '../api/hooks';
import type { Contact } from '../api/types';
import { TagBadges } from '../components/bits';
import { DeleteConfirm, RowActions } from '../components/row-actions';
import { EntityTable } from '../components/entity-table';
import { ContactFormSheet } from '../components/form-sheets';
import { ImportDialog } from '../components/import-dialog';
import { useCrmT } from '../i18n/use-crm-t';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Contact>();
const SORTABLE = ['name', 'createdAt', 'updatedAt'] as const;

interface ColumnActions {
  canWrite: boolean;
  onEdit: (contact: Contact) => void;
  onDelete: (contact: Contact) => void;
}

function useContactColumns({ canWrite, onEdit, onDelete }: ColumnActions) {
  const t = useCrmT();
  return useMemo<DataTableColumn<Contact>[]>(
    () =>
      col.columns([
        col.accessor('name', {
          id: 'name',
          header: t('contacts.fields.name'),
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
          header: t('contacts.fields.email'),
          enableSorting: false,
        }),
        col.accessor('phone', {
          id: 'phone',
          header: t('contacts.fields.phone'),
          enableSorting: false,
        }),
        col.display({
          id: 'company',
          header: t('contacts.fields.company'),
          cell: ({ row }) =>
            row.original.company ? (
              <Link className="hover:underline" to={crmPaths.company(row.original.company.id)}>
                {row.original.company.name}
              </Link>
            ) : null,
        }),
        col.display({
          id: 'tags',
          header: t('common.tags'),
          cell: ({ row }) => <TagBadges tags={row.original.tags} />,
        }),
        col.display({
          id: 'actions',
          header: () => <span className="sr-only">{t('common.actions')}</span>,
          cell: ({ row }) => (
            <RowActions
              canWrite={canWrite}
              name={row.original.name}
              onEdit={() => onEdit(row.original)}
              onDelete={() => onDelete(row.original)}
            />
          ),
        }),
      ]),
    [t, canWrite, onEdit, onDelete],
  );
}

export function ContactsPage() {
  const t = useCrmT();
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

  const edit = useCallback((contact: Contact) => {
    setEditing(contact);
    setFormOpen(true);
  }, []);
  const columns = useContactColumns({ canWrite, onEdit: edit, onDelete: setDeleting });

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('contacts.title')}
        description={t('contacts.description')}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <a href={client.contacts.exportUrl({ q: debounced })} download="contacts.csv">
                {t('contacts.export')}
              </a>
            </Button>
            {canImport ? (
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                {t('contacts.import')}
              </Button>
            ) : null}
            {canWrite ? (
              <Button
                onClick={() => {
                  setEditing(undefined);
                  setFormOpen(true);
                }}
              >
                {t('contacts.new')}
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
        label={t('contacts.title')}
        emptyTitle={t('contacts.emptyTitle')}
        emptyDescription={t('contacts.emptyDescription')}
      />
      <ContactFormSheet open={formOpen} onOpenChange={setFormOpen} record={editing} />
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <DeleteConfirm
        target={deleting}
        label={(contact) => contact.name}
        onClose={() => setDeleting(undefined)}
        onDelete={async (contact) => {
          await client.contacts.remove(contact.id, contact.version);
          await invalidate('contacts', 'deals', 'dashboard');
        }}
      />
    </section>
  );
}
