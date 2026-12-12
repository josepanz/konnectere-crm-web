import {
  Badge,
  Button,
  ConfirmDialog,
  createDataTableColumns,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type DataTableColumn,
} from '@konnectere/ui';
import { usePermission } from '@konnectere/auth-web';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useDebouncedValue, useEntityList, useInvalidate } from '../api/hooks';
import { useCrm } from '../api/hooks';
import { COMPANY_SIZES, type Company, type CompanySize } from '../api/types';
import { TagBadges } from '../components/bits';
import { EntityTable } from '../components/entity-table';
import { CompanyFormSheet } from '../components/form-sheets';
import { useMessages } from '../i18n/i18n';
import { formatDate } from '../lib/format';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Company>();
const SORTABLE = ['name', 'createdAt', 'updatedAt'] as const;
const ANY = '__any__';

export function CompaniesPage() {
  const t = useMessages();
  const client = useCrm();
  const invalidate = useInvalidate();
  const canWrite = usePermission(PERM.companiesWrite);
  const [search, setSearch] = useState('');
  const [size, setSize] = useState<CompanySize | undefined>();
  const debounced = useDebouncedValue(search);
  const [editing, setEditing] = useState<Company | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Company | undefined>();

  const list = useEntityList<Company>({
    resource: 'companies',
    filters: { size },
    search: debounced,
    sortable: SORTABLE,
    fetcher: (params) => client.companies.list(params),
  });

  const columns = useMemo<DataTableColumn<Company>[]>(
    () =>
      col.columns([
        col.accessor('name', {
          id: 'name',
          header: t.companies.fields.name,
          cell: ({ row }) => (
            <Link
              className="font-medium text-primary hover:underline"
              to={crmPaths.company(row.original.id)}
            >
              {row.original.name}
            </Link>
          ),
        }),
        col.accessor('industry', {
          id: 'industry',
          header: t.companies.fields.industry,
          enableSorting: false,
        }),
        col.accessor('size', {
          id: 'size',
          header: t.companies.fields.size,
          enableSorting: false,
          cell: ({ row }) =>
            row.original.size ? (
              <Badge variant="outline">{t.companies.sizes[row.original.size]}</Badge>
            ) : null,
        }),
        col.accessor('city', { id: 'city', header: t.companies.fields.city, enableSorting: false }),
        col.display({
          id: 'tags',
          header: t.common.tags,
          cell: ({ row }) => <TagBadges tags={row.original.tags} />,
        }),
        col.accessor('createdAt', {
          id: 'createdAt',
          header: t.common.createdAt,
          cell: ({ row }) => formatDate(row.original.createdAt),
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
        title={t.companies.title}
        description={t.companies.description}
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setEditing(undefined);
                setFormOpen(true);
              }}
            >
              {t.companies.new}
            </Button>
          ) : null
        }
      />
      <EntityTable<Company>
        columns={columns}
        list={list}
        search={search}
        onSearchChange={setSearch}
        label={t.companies.title}
        emptyTitle={t.companies.emptyTitle}
        emptyDescription={t.companies.emptyDescription}
        toolbar={
          <Select
            value={size ?? ANY}
            onValueChange={(v) => setSize(v === ANY ? undefined : (v as CompanySize))}
          >
            <SelectTrigger aria-label={t.companies.fields.size} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{t.common.allSizes}</SelectItem>
              {COMPANY_SIZES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t.companies.sizes[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <CompanyFormSheet open={formOpen} onOpenChange={setFormOpen} record={editing} />
      <ConfirmDialog
        open={deleting !== undefined}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title={t.common.confirmDeleteTitle}
        description={deleting ? t.common.confirmDelete(deleting.name) : ''}
        confirmLabel={t.common.delete}
        tone="destructive"
        onConfirm={async () => {
          if (deleting) {
            await client.companies.remove(deleting.id).catch(() => undefined);
            await invalidate('companies', 'contacts', 'deals', 'dashboard');
          }
          setDeleting(undefined);
        }}
      />
    </section>
  );
}
