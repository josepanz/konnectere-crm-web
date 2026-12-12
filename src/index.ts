export { crmModule, default } from './module';
export { createCrmClient, DEFAULT_CRM_BASE_URL, type CrmClient, type Resource } from './api/client';
export type * from './api/types';
export { I18nProvider, messagesFor } from './i18n/i18n';
export { catalogs, en, es, type Messages } from './i18n/messages';
export { CRM_BASE_PATH, crmPaths } from './lib/paths';
export { ALL_PERMISSIONS, PERM } from './lib/permissions';
export { formatDate, formatDateTime, formatMoney } from './lib/format';
