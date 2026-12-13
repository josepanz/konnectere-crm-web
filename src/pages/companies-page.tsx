import {
  Badge,
  Button,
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
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useDebouncedValue, useEntityList, useInvalidate } from '../api/hooks';
import { useCrm } from '../api/hooks';
import { COMPANY_SIZES, type Company, type CompanySize } from '../api/types';
import { TagBadges } from '../components/bits';
import { DeleteConfirm, RowActions } from '../components/row-actions';
import { EntityTable } from '../components/entity-table';
import { CompanyFormSheet } from '../components/form-sheets';
import { useCrmT } from '../i18n/use-crm-t';
import { useFormat } from '../i18n/use-format';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

const col = createDataTableColumns<Company>();
const SORTABLE = ['name', 'createdAt', 'updatedAt'] as const;
const ANY = '__any__';

interface ColumnActions {
  canWrite: boolean;
  onEdit: (company: Company) => void;
  onDelete: (company: Company) => void;
}

function useCompanyColumns({ canWrite, onEdit, onDelete }: ColumnActions) {
  const t = useCrmT();
  const fmt = useFormat();
  return useMemo<DataTableColumn<Company>[]>(
    () =>
      col.columns([
        col.accessor('name', {
          id: 'name',
          header: t('companies.fields.name'),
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
          header: t('companies.fields.industry'),
          enableSorting: false,
        }),
        col.accessor('size', {
          id: 'size',
          header: t('companies.fields.size'),
          enableSorting: false,
          cell: ({ row }) =>
            row.original.size ? (
              <Badge variant="outline">{t(`companies.sizes.${row.original.size}`)}</Badge>
            ) : null,
        }),
        col.accessor('city', {
          id: 'city',
          header: t('companies.fields.city'),
          enableSorting: false,
        }),
        col.display({
          id: 'tags',
          header: t('common.tags'),
          cell: ({ row }) => <TagBadges tags={row.original.tags} />,
        }),
        col.accessor('createdAt', {
          id: 'createdAt',
          header: t('common.createdAt'),
          cell: ({ row }) => fmt.date(row.original.createdAt),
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
    [t, fmt, canWrite, onEdit, onDelete],
  );
}

function SizeFilter({
  value,
  onChange,
}: {
  value: CompanySize | undefined;
  onChange: (size: CompanySize | undefined) => void;
}) {
  const t = useCrmT();
  return (
    <Select
      value={value ?? ANY}
      onValueChange={(v) => onChange(v === ANY ? undefined : (v as CompanySize))}
    >
      <SelectTrigger aria-label={t('companies.fields.size')} className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{t('common.allSizes')}</SelectItem>
        {COMPANY_SIZES.map((s) => (
          <SelectItem key={s} value={s}>
            {t(`companies.sizes.${s}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CompaniesPage() {
  const t = useCrmT();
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

  const edit = useCallback((company: Company) => {
    setEditing(company);
    setFormOpen(true);
  }, []);
  const columns = useCompanyColumns({ canWrite, onEdit: edit, onDelete: setDeleting });

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('companies.title')}
        description={t('companies.description')}
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setEditing(undefined);
                setFormOpen(true);
              }}
            >
              {t('companies.new')}
            </Button>
          ) : null
        }
      />
      <EntityTable<Company>
        columns={columns}
        list={list}
        search={search}
        onSearchChange={setSearch}
        label={t('companies.title')}
        emptyTitle={t('companies.emptyTitle')}
        emptyDescription={t('companies.emptyDescription')}
        toolbar={<SizeFilter value={size} onChange={setSize} />}
      />
      <CompanyFormSheet open={formOpen} onOpenChange={setFormOpen} record={editing} />
      <DeleteConfirm
        target={deleting}
        label={(company) => company.name}
        onClose={() => setDeleting(undefined)}
        onDelete={async (company) => {
          await client.companies.remove(company.id, company.version);
          await invalidate('companies', 'contacts', 'deals', 'dashboard');
        }}
      />
    </section>
  );
}
