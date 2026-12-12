/** Tipos del contrato REST de konnectere-crm-bff (`/api/crm/v1`). Las fechas llegan como ISO 8601 y los montos como string decimal. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface Versioned {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagRef {
  id: string;
  name: string;
  color: string | null;
}

export interface Tag extends TagRef {
  createdAt: string;
}

export type CompanySize = 'MICRO' | 'SMALL' | 'MEDIUM' | 'LARGE' | 'ENTERPRISE';
export const COMPANY_SIZES: readonly CompanySize[] = [
  'MICRO',
  'SMALL',
  'MEDIUM',
  'LARGE',
  'ENTERPRISE',
];

export interface Company extends Versioned {
  name: string;
  taxId: string | null;
  industry: string | null;
  size: CompanySize | null;
  website: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  ownerId: string;
  tags: TagRef[];
}

export interface Contact extends Versioned {
  name: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  companyId: string | null;
  company: { id: string; name: string } | null;
  ownerId: string;
  tags: TagRef[];
}

export type StageKind = 'OPEN' | 'WON' | 'LOST';

export interface Stage {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  defaultProbability: number;
  kind: StageKind;
  version: number;
}

export interface Pipeline {
  id: string;
  name: string;
  isDefault: boolean;
  version: number;
  stages: Stage[];
}

export interface Deal extends Versioned {
  title: string;
  amount: string;
  currency: string;
  pipelineId: string;
  stageId: string;
  stage: { id: string; name: string; kind: StageKind; position: number };
  probability: number;
  expectedCloseDate: string | null;
  closedAt: string | null;
  companyId: string | null;
  company: { id: string; name: string } | null;
  contactId: string | null;
  contact: { id: string; name: string } | null;
  ownerId: string;
  tags: TagRef[];
}

export type ActivityType = 'CALL' | 'MEETING' | 'TASK' | 'NOTE';
export const ACTIVITY_TYPES: readonly ActivityType[] = ['CALL', 'MEETING', 'TASK', 'NOTE'];

export interface Activity extends Versioned {
  type: ActivityType;
  subject: string;
  notes: string | null;
  dueAt: string | null;
  completedAt: string | null;
  system: boolean;
  companyId: string | null;
  company: { id: string; name: string } | null;
  contactId: string | null;
  contact: { id: string; name: string } | null;
  dealId: string | null;
  deal: { id: string; title: string } | null;
  ownerId: string;
}

export interface BoardColumn {
  stage: Stage;
  count: number;
  deals: Deal[];
}

export interface Board {
  pipeline: { id: string; name: string };
  columns: BoardColumn[];
}

export interface Money {
  currency: string;
  amount: string;
}

export interface DashboardStage {
  id: string;
  name: string;
  position: number;
  kind: StageKind;
  count: number;
  amounts: Money[];
}

export interface Dashboard {
  pipeline: { id: string; name: string } | null;
  stages: DashboardStage[];
  openDeals: number;
  weighted: Money[];
  wonThisMonth: { count: number; amounts: Money[] };
  overdueActivities: number;
}

export interface ImportError {
  row: number;
  field?: string;
  message: string;
}

export interface ImportReport {
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  failed: number;
  errors: ImportError[];
  errorsTruncated: boolean;
}

/** Parámetros comunes de listados. */
export interface ListQuery {
  cursor?: string | undefined;
  limit?: number;
  sort?: string | undefined;
  q?: string | undefined;
  [filter: string]: string | number | boolean | undefined;
}

export type Query = Record<string, string | number | boolean | undefined>;
