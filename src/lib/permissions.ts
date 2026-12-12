import type { Permission } from '@konnectere/contracts';

/** Permisos del módulo (formato `modulo:recurso.accion`). */
export const PERM = {
  companiesRead: 'crm:companies.read',
  companiesWrite: 'crm:companies.write',
  contactsRead: 'crm:contacts.read',
  contactsWrite: 'crm:contacts.write',
  dealsRead: 'crm:deals.read',
  dealsWrite: 'crm:deals.write',
  activitiesRead: 'crm:activities.read',
  activitiesWrite: 'crm:activities.write',
  pipelinesWrite: 'crm:pipelines.write',
  importWrite: 'crm:import.write',
} as const satisfies Record<string, Permission>;

export const ALL_PERMISSIONS: readonly Permission[] = Object.values(PERM);
