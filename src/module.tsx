import { defineModule, type KonnectereModule, type NavItem } from '@konnectere/contracts';
import { RequireAuth, RequirePermission } from '@konnectere/auth-web';
import type { Permission } from '@konnectere/contracts';
import type { ReactElement } from 'react';
import { setModuleHttp } from './api/default-client';
import { crmText, DEFAULT_LOCALE, setLocale } from './i18n/i18n';
import { CRM_BASE_PATH, crmPaths } from './lib/paths';
import { ALL_PERMISSIONS, PERM } from './lib/permissions';
import { ActivitiesPage } from './pages/activities-page';
import { CompaniesPage } from './pages/companies-page';
import { CompanyDetailPage } from './pages/company-detail-page';
import { ContactDetailPage } from './pages/contact-detail-page';
import { ContactsPage } from './pages/contacts-page';
import { DashboardPage } from './pages/dashboard-page';
import { DealsPage } from './pages/deals-page';
import { PipelinesPage } from './pages/pipelines-page';

/** Cada ruta exige sesión y el permiso de lectura de su recurso (el BFF vuelve a validarlo). */
const guarded = (permission: Permission | Permission[], element: ReactElement): ReactElement => (
  <RequireAuth>
    <RequirePermission permission={permission}>{element}</RequirePermission>
  </RequireAuth>
);

/** Árbol de navegación con las etiquetas del catálogo `crm` (los ids, rutas y permisos no cambian). */
function buildNavigation(locale: string): NavItem[] {
  const t = (key: string) => crmText(locale, key);
  return [
    {
      id: 'crm',
      label: 'CRM',
      path: crmPaths.dashboard,
      icon: 'briefcase',
      order: 100,
      children: [
        {
          id: 'crm-dashboard',
          label: t('nav.dashboard'),
          path: crmPaths.dashboard,
          icon: 'bar-chart',
          order: 1,
          permission: PERM.dealsRead,
        },
        {
          id: 'crm-companies',
          label: t('nav.companies'),
          path: crmPaths.companies,
          icon: 'building',
          order: 2,
          permission: PERM.companiesRead,
        },
        {
          id: 'crm-contacts',
          label: t('nav.contacts'),
          path: crmPaths.contacts,
          icon: 'users',
          order: 3,
          permission: PERM.contactsRead,
        },
        {
          id: 'crm-deals',
          label: t('nav.deals'),
          path: crmPaths.deals,
          icon: 'dashboard',
          order: 4,
          permission: PERM.dealsRead,
        },
        {
          id: 'crm-activities',
          label: t('nav.activities'),
          path: crmPaths.activities,
          icon: 'calendar',
          order: 5,
          permission: PERM.activitiesRead,
        },
        {
          id: 'crm-pipelines',
          label: t('nav.pipelines'),
          path: crmPaths.pipelines,
          icon: 'settings',
          order: 6,
          permission: PERM.pipelinesWrite,
        },
      ],
    },
  ];
}

/**
 * Manifest `KonnectereModule` del MFE de CRM (dominio de ejemplo del ecosistema).
 * Rutas relativas a `basePath` (`/crm`): `` (panel), `companies`, `companies/:id`, `contacts`, `contacts/:id`,
 * `deals` (kanban + tabla), `activities` y `settings/pipelines`. Requiere `SessionProvider` y `QueryClientProvider` en el host.
 */
export const crmModule: KonnectereModule = defineModule({
  id: 'crm',
  displayName: 'CRM',
  version: __CRM_WEB_VERSION__,
  basePath: CRM_BASE_PATH,
  permissions: ALL_PERMISSIONS,
  navigation: buildNavigation(DEFAULT_LOCALE),
  routes: {
    private: [
      { index: true, element: guarded(PERM.dealsRead, <DashboardPage />) },
      { path: 'companies', element: guarded(PERM.companiesRead, <CompaniesPage />) },
      { path: 'companies/:id', element: guarded(PERM.companiesRead, <CompanyDetailPage />) },
      { path: 'contacts', element: guarded(PERM.contactsRead, <ContactsPage />) },
      { path: 'contacts/:id', element: guarded(PERM.contactsRead, <ContactDetailPage />) },
      { path: 'deals', element: guarded(PERM.dealsRead, <DealsPage />) },
      { path: 'activities', element: guarded(PERM.activitiesRead, <ActivitiesPage />) },
      { path: 'settings/pipelines', element: guarded(PERM.pipelinesWrite, <PipelinesPage />) },
    ],
  },
  init(ctx) {
    setModuleHttp(ctx.http);
    setLocale(ctx.i18n?.locale);
    // El manifest se crea al importar (sin locale): al iniciar se re-etiqueta la navegación.
    crmModule.navigation.splice(
      0,
      crmModule.navigation.length,
      ...buildNavigation(ctx.i18n?.locale ?? DEFAULT_LOCALE),
    );
  },
});

export default crmModule;
