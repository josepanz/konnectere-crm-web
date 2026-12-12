export const CRM_BASE_PATH = '/crm';

/** Rutas absolutas (con `basePath`); las rutas del manifest son relativas a ellas. */
export const crmPaths = {
  dashboard: CRM_BASE_PATH,
  companies: `${CRM_BASE_PATH}/companies`,
  contacts: `${CRM_BASE_PATH}/contacts`,
  deals: `${CRM_BASE_PATH}/deals`,
  activities: `${CRM_BASE_PATH}/activities`,
  pipelines: `${CRM_BASE_PATH}/settings/pipelines`,
  company: (id: string) => `${CRM_BASE_PATH}/companies/${id}`,
  contact: (id: string) => `${CRM_BASE_PATH}/contacts/${id}`,
} as const;
