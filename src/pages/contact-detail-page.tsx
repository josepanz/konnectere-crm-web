import { usePermission } from '@konnectere/auth-web';
import { Button } from '@konnectere/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { crmKey, useCrm } from '../api/hooks';
import { TagBadges } from '../components/bits';
import { ContactFormSheet } from '../components/form-sheets';
import { useCrmT } from '../i18n/use-crm-t';
import { crmPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';
import { DetailShell, Field, retryUnlessNotFound } from './entity-detail';

export function ContactDetailPage() {
  const { id = '' } = useParams();
  const t = useCrmT();
  const client = useCrm();
  const canWrite = usePermission(PERM.contactsWrite);
  const [editing, setEditing] = useState(false);
  const query = useQuery({
    queryKey: crmKey('contacts', 'detail', id),
    queryFn: () => client.contacts.get(id),
    retry: retryUnlessNotFound,
  });
  const contact = query.data;
  return (
    <>
      <DetailShell
        title={contact?.name ?? ''}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        breadcrumbs={[
          { label: t('contacts.title'), href: crmPaths.contacts },
          { label: contact?.name ?? '…' },
        ]}
        scope={{ kind: 'contact', id }}
        actions={
          canWrite && contact ? (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t('common.edit')}
            </Button>
          ) : null
        }
        data={
          contact ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label={t('contacts.fields.email')}>{contact.email}</Field>
              <Field label={t('contacts.fields.phone')}>{contact.phone}</Field>
              <Field label={t('contacts.fields.jobTitle')}>{contact.jobTitle}</Field>
              <Field label={t('contacts.fields.company')}>
                {contact.company ? (
                  <Link
                    className="text-primary hover:underline"
                    to={crmPaths.company(contact.company.id)}
                  >
                    {contact.company.name}
                  </Link>
                ) : null}
              </Field>
              <Field label={t('common.tags')}>
                <TagBadges tags={contact.tags} />
              </Field>
            </dl>
          ) : null
        }
      />
      {contact ? (
        <ContactFormSheet open={editing} onOpenChange={setEditing} record={contact} />
      ) : null}
    </>
  );
}
