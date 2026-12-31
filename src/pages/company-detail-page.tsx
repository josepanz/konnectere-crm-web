import { usePermission } from '@konnectere/auth-web';
import { Button } from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { crmKey, useCrm } from '../api/hooks';
import { TagBadges } from '../components/bits';
import { CompanyFormSheet } from '../components/form-sheets';
import { useCrmT } from '../i18n/use-crm-t';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { DetailShell, Field, retryUnlessNotFound } from './entity-detail';

export function CompanyDetailPage() {
  const { id = '' } = useParams();
  const t = useCrmT();
  const client = useCrm();
  const canWrite = usePermission(PERM.companiesWrite);
  const [editing, setEditing] = useState(false);
  const query = useQuery({
    queryKey: crmKey('companies', 'detail', id),
    queryFn: () => client.companies.get(id),
    retry: retryUnlessNotFound,
  });
  const company = query.data;
  return (
    <>
      <DetailShell
        title={company?.name ?? ''}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        breadcrumbs={[
          { label: t('companies.title'), href: crmPaths.companies },
          { label: company?.name ?? '…' },
        ]}
        scope={{ kind: 'company', id }}
        actions={
          canWrite && company ? (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t('common.edit')}
            </Button>
          ) : null
        }
        data={
          company ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label={t('companies.fields.taxId')}>{company.taxId}</Field>
              <Field label={t('companies.fields.industry')}>{company.industry}</Field>
              <Field label={t('companies.fields.size')}>
                {company.size ? t(`companies.sizes.${company.size}`) : ''}
              </Field>
              <Field label={t('companies.fields.website')}>{company.website}</Field>
              <Field label={t('companies.fields.address')}>
                {[company.address, company.city, company.country].filter(Boolean).join(', ')}
              </Field>
              <Field label={t('common.tags')}>
                <TagBadges tags={company.tags} />
              </Field>
            </dl>
          ) : null
        }
      />
      {company ? (
        <CompanyFormSheet open={editing} onOpenChange={setEditing} record={company} />
      ) : null}
    </>
  );
}
