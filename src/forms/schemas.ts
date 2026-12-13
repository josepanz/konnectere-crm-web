import { z } from 'zod';
import type { TFunction } from '@konnectere/ui';
import { ACTIVITY_TYPES, COMPANY_SIZES } from '../api/types';
import { fromLocalInput } from '../lib/format';

const text = (max: number) => z.string().trim().max(max);

/** Esquemas de formulario (valores = strings de los inputs). `toBody` los convierte al cuerpo del BFF. */
export function companySchema(t: TFunction) {
  return z.object({
    name: text(200).min(1, t('forms.required')),
    taxId: text(50),
    industry: text(100),
    size: z.enum(['', ...COMPANY_SIZES]),
    website: text(300).refine((v) => v === '' || /^https?:\/\//.test(v), t('forms.invalidUrl')),
    address: text(300),
    city: text(100),
    country: text(2).refine((v) => v === '' || v.length === 2, t('forms.invalidCountry')),
    tagIds: z.array(z.string()),
  });
}
export type CompanyValues = z.infer<ReturnType<typeof companySchema>>;

export function contactSchema(t: TFunction) {
  return z.object({
    name: text(200).min(1, t('forms.required')),
    email: text(320).refine(
      (v) => v === '' || z.email().safeParse(v).success,
      t('forms.invalidEmail'),
    ),
    phone: text(40),
    jobTitle: text(120),
    companyId: z.string(),
    tagIds: z.array(z.string()),
  });
}
export type ContactValues = z.infer<ReturnType<typeof contactSchema>>;

export function dealSchema(t: TFunction) {
  return z.object({
    title: text(200).min(1, t('forms.required')),
    amount: z
      .string()
      .trim()
      .regex(/^\d{1,16}([.,]\d{1,2})?$/, t('forms.invalidAmount')),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, t('forms.invalidCurrency')),
    stageId: z.string(),
    companyId: z.string(),
    contactId: z.string(),
    expectedCloseDate: z.string(),
    tagIds: z.array(z.string()),
  });
}
export type DealValues = z.infer<ReturnType<typeof dealSchema>>;

export function activitySchema(t: TFunction) {
  return z.object({
    type: z.enum(ACTIVITY_TYPES),
    subject: text(200).min(1, t('forms.required')),
    notes: text(4000),
    dueAt: z.string(),
    companyId: z.string(),
    contactId: z.string(),
    dealId: z.string(),
  });
}
export type ActivityValues = z.infer<ReturnType<typeof activitySchema>>;

export function stageSchema(t: TFunction) {
  return z.object({
    name: text(80).min(1, t('forms.required')),
    defaultProbability: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, t('forms.invalidProbability'))
      .refine((v) => Number(v) <= 100, t('forms.invalidProbability')),
    kind: z.enum(['OPEN', 'WON', 'LOST']),
  });
}
export type StageValues = z.infer<ReturnType<typeof stageSchema>>;

const nul = (v: string): string | null => (v.trim() === '' ? null : v.trim());

export const toCompanyBody = (v: CompanyValues) => ({
  name: v.name,
  taxId: nul(v.taxId),
  industry: nul(v.industry),
  size: v.size === '' ? null : v.size,
  website: nul(v.website),
  address: nul(v.address),
  city: nul(v.city),
  country: nul(v.country),
  tagIds: v.tagIds,
});

export const toContactBody = (v: ContactValues) => ({
  name: v.name,
  email: nul(v.email),
  phone: nul(v.phone),
  jobTitle: nul(v.jobTitle),
  companyId: nul(v.companyId),
  tagIds: v.tagIds,
});

export const toDealBody = (v: DealValues) => ({
  title: v.title,
  amount: v.amount.replace(',', '.'),
  currency: v.currency,
  ...(v.stageId ? { stageId: v.stageId } : {}),
  companyId: nul(v.companyId),
  contactId: nul(v.contactId),
  expectedCloseDate: nul(v.expectedCloseDate),
  tagIds: v.tagIds,
});

export const toActivityBody = (v: ActivityValues) => ({
  type: v.type,
  subject: v.subject,
  notes: nul(v.notes),
  dueAt: fromLocalInput(v.dueAt),
  companyId: nul(v.companyId),
  contactId: nul(v.contactId),
  dealId: nul(v.dealId),
});
