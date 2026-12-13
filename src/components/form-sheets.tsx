import { useQueryClient } from '@tanstack/react-query';
import { crmKey, useCrm, useInvalidate, usePipelines } from '../api/hooks';
import type { Activity, Company, Contact, Deal } from '../api/types';
import { COMPANY_SIZES } from '../api/types';
import { useCrmT } from '../i18n/use-crm-t';
import { toLocalInput } from '../lib/format';
import {
  activitySchema,
  companySchema,
  contactSchema,
  dealSchema,
  toActivityBody,
  toCompanyBody,
  toContactBody,
  toDealBody,
  type ActivityValues,
  type CompanyValues,
  type ContactValues,
  type DealValues,
} from '../forms/schemas';
import { useRelationOptions, useTagOptions } from './bits';
import { EntityForm } from './entity-form';

interface SheetProps<T> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Registro a editar; sin él, es una alta. */
  record?: T | undefined;
}

/** Valor del registro o, si es nulo, el de respaldo. */
const or = <T,>(value: T | null | undefined, fallback: T): T => value ?? fallback;

const fromCompany = (c: Company, f: CompanyValues): CompanyValues => ({
  name: c.name,
  taxId: or(c.taxId, f.taxId),
  industry: or(c.industry, f.industry),
  size: or(c.size, f.size),
  website: or(c.website, f.website),
  address: or(c.address, f.address),
  city: or(c.city, f.city),
  country: or(c.country, f.country),
  tagIds: c.tags.map((tag) => tag.id),
});

const companyDefaults = (c?: Company): CompanyValues => {
  const empty: CompanyValues = {
    name: '',
    taxId: '',
    industry: '',
    size: '',
    website: '',
    address: '',
    city: '',
    country: '',
    tagIds: [],
  };
  return c ? fromCompany(c, empty) : empty;
};

export function CompanyFormSheet({ open, onOpenChange, record }: SheetProps<Company>) {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  const tags = useTagOptions();
  return (
    <EntityForm<CompanyValues>
      open={open}
      onOpenChange={onOpenChange}
      title={record ? t('companies.edit') : t('companies.new')}
      schema={companySchema(t)}
      defaultValues={companyDefaults(record)}
      fields={[
        { name: 'name', label: t('companies.fields.name'), kind: 'text' },
        { name: 'taxId', label: t('companies.fields.taxId'), kind: 'text' },
        { name: 'industry', label: t('companies.fields.industry'), kind: 'text' },
        {
          name: 'size',
          label: t('companies.fields.size'),
          kind: 'select',
          allowEmpty: true,
          options: COMPANY_SIZES.map((s) => ({ value: s, label: t(`companies.sizes.${s}`) })),
        },
        { name: 'website', label: t('companies.fields.website'), kind: 'url' },
        { name: 'address', label: t('companies.fields.address'), kind: 'text' },
        { name: 'city', label: t('companies.fields.city'), kind: 'text' },
        { name: 'country', label: t('companies.fields.country'), kind: 'text' },
        { name: 'tagIds', label: t('common.tags'), kind: 'tags', options: tags },
      ]}
      onSubmit={async (values) => {
        const body = toCompanyBody(values);
        if (record) await client.companies.update(record.id, record.version, body);
        else await client.companies.create(body);
        await invalidate('companies', 'dashboard');
      }}
      onReload={async () => {
        await invalidate('companies');
        return record ? companyDefaults(await client.companies.get(record.id)) : undefined;
      }}
    />
  );
}

const contactDefaults = (c?: Contact): ContactValues => ({
  name: c?.name ?? '',
  email: c?.email ?? '',
  phone: c?.phone ?? '',
  jobTitle: c?.jobTitle ?? '',
  companyId: c?.companyId ?? '',
  tagIds: c?.tags.map((tag) => tag.id) ?? [],
});

export function ContactFormSheet({ open, onOpenChange, record }: SheetProps<Contact>) {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  const tags = useTagOptions();
  const companies = useRelationOptions('companies', open);
  return (
    <EntityForm<ContactValues>
      open={open}
      onOpenChange={onOpenChange}
      title={record ? t('contacts.edit') : t('contacts.new')}
      schema={contactSchema(t)}
      defaultValues={contactDefaults(record)}
      fields={[
        { name: 'name', label: t('contacts.fields.name'), kind: 'text' },
        { name: 'email', label: t('contacts.fields.email'), kind: 'email' },
        { name: 'phone', label: t('contacts.fields.phone'), kind: 'text' },
        { name: 'jobTitle', label: t('contacts.fields.jobTitle'), kind: 'text' },
        {
          name: 'companyId',
          label: t('contacts.fields.company'),
          kind: 'combobox',
          options: companies,
        },
        { name: 'tagIds', label: t('common.tags'), kind: 'tags', options: tags },
      ]}
      onSubmit={async (values) => {
        const body = toContactBody(values);
        if (record) await client.contacts.update(record.id, record.version, body);
        else await client.contacts.create(body);
        await invalidate('contacts');
      }}
      onReload={async () => {
        await invalidate('contacts');
        return record ? contactDefaults(await client.contacts.get(record.id)) : undefined;
      }}
    />
  );
}

const fromDeal = (d: Deal, f: DealValues): DealValues => ({
  title: d.title,
  amount: d.amount,
  currency: d.currency,
  stageId: d.stageId,
  companyId: or(d.companyId, f.companyId),
  contactId: or(d.contactId, f.contactId),
  expectedCloseDate: or(d.expectedCloseDate?.slice(0, 10), f.expectedCloseDate),
  tagIds: d.tags.map((tag) => tag.id),
});

const dealDefaults = (d?: Deal, stageId = '', companyId = '', contactId = ''): DealValues => {
  const empty: DealValues = {
    title: '',
    amount: '',
    currency: 'USD',
    stageId,
    companyId,
    contactId,
    expectedCloseDate: '',
    tagIds: [],
  };
  return d ? fromDeal(d, empty) : empty;
};

export function DealFormSheet({
  open,
  onOpenChange,
  record,
  companyId,
  contactId,
}: SheetProps<Deal> & { companyId?: string; contactId?: string }) {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  const queryClient = useQueryClient();
  const tags = useTagOptions();
  const companies = useRelationOptions('companies', open);
  const contacts = useRelationOptions('contacts', open);
  const pipelines = usePipelines().data ?? [];
  const pipeline =
    pipelines.find((p) => p.id === record?.pipelineId) ??
    pipelines.find((p) => p.isDefault) ??
    pipelines[0];
  return (
    <EntityForm<DealValues>
      open={open}
      onOpenChange={onOpenChange}
      title={record ? t('deals.edit') : t('deals.new')}
      schema={dealSchema(t)}
      defaultValues={dealDefaults(record, pipeline?.stages[0]?.id, companyId, contactId)}
      fields={[
        { name: 'title', label: t('deals.fields.title'), kind: 'text' },
        { name: 'amount', label: t('deals.fields.amount'), kind: 'number' },
        { name: 'currency', label: t('deals.fields.currency'), kind: 'text' },
        ...(record
          ? []
          : [
              {
                name: 'stageId' as const,
                label: t('deals.fields.stage'),
                kind: 'select' as const,
                options: (pipeline?.stages ?? []).map((s) => ({ value: s.id, label: s.name })),
              },
            ]),
        {
          name: 'companyId',
          label: t('deals.fields.company'),
          kind: 'combobox',
          options: companies,
        },
        {
          name: 'contactId',
          label: t('deals.fields.contact'),
          kind: 'combobox',
          options: contacts,
        },
        { name: 'expectedCloseDate', label: t('deals.fields.expectedCloseDate'), kind: 'date' },
        { name: 'tagIds', label: t('common.tags'), kind: 'tags', options: tags },
      ]}
      onSubmit={async (values) => {
        const { stageId: _stage, ...rest } = toDealBody(values);
        if (record) await client.deals.update(record.id, record.version, rest);
        else
          await client.deals.create({
            ...rest,
            ...(values.stageId ? { stageId: values.stageId } : {}),
          });
        await invalidate('deals', 'dashboard');
      }}
      onReload={async () => {
        await queryClient.invalidateQueries({ queryKey: crmKey('deals') });
        return record ? dealDefaults(await client.deals.get(record.id)) : undefined;
      }}
    />
  );
}

type ActivityContext = { companyId?: string; contactId?: string; dealId?: string };

const fromActivity = (a: Activity, f: ActivityValues): ActivityValues => ({
  type: a.type,
  subject: a.subject,
  notes: or(a.notes, f.notes),
  dueAt: toLocalInput(a.dueAt),
  companyId: or(a.companyId, f.companyId),
  contactId: or(a.contactId, f.contactId),
  dealId: or(a.dealId, f.dealId),
});

const activityDefaults = (a?: Activity, ctx: ActivityContext = {}): ActivityValues => {
  const empty: ActivityValues = {
    type: 'TASK',
    subject: '',
    notes: '',
    dueAt: toLocalInput(undefined),
    companyId: ctx.companyId ?? '',
    contactId: ctx.contactId ?? '',
    dealId: ctx.dealId ?? '',
  };
  return a ? fromActivity(a, empty) : empty;
};

export function ActivityFormSheet({
  open,
  onOpenChange,
  record,
  context,
}: SheetProps<Activity> & {
  context?: { companyId?: string; contactId?: string; dealId?: string };
}) {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  const companies = useRelationOptions('companies', open);
  const contacts = useRelationOptions('contacts', open);
  return (
    <EntityForm<ActivityValues>
      open={open}
      onOpenChange={onOpenChange}
      title={record ? t('activities.edit') : t('activities.new')}
      schema={activitySchema(t)}
      defaultValues={activityDefaults(record, context)}
      fields={[
        {
          name: 'type',
          label: t('activities.fields.type'),
          kind: 'select',
          options: (['CALL', 'MEETING', 'TASK', 'NOTE'] as const).map((v) => ({
            value: v,
            label: t(`activities.types.${v}`),
          })),
        },
        { name: 'subject', label: t('activities.fields.subject'), kind: 'text' },
        { name: 'dueAt', label: t('activities.fields.dueAt'), kind: 'datetime' },
        { name: 'notes', label: t('activities.fields.notes'), kind: 'textarea' },
        {
          name: 'companyId',
          label: t('activities.fields.company'),
          kind: 'combobox',
          options: companies,
        },
        {
          name: 'contactId',
          label: t('activities.fields.contact'),
          kind: 'combobox',
          options: contacts,
        },
      ]}
      onSubmit={async (values) => {
        const body = toActivityBody(values);
        if (record) await client.activities.update(record.id, record.version, body);
        else await client.activities.create(body);
        await invalidate('activities', 'dashboard', 'companies', 'contacts');
      }}
      onReload={async () => {
        await invalidate('activities');
        return record ? activityDefaults(await client.activities.get(record.id)) : undefined;
      }}
    />
  );
}
