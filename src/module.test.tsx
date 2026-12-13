import { moduleSchema } from '@konnectere/contracts';
import { screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { crmModule } from './module';
import { db, makeSession } from './test/bff';
import { makeQueryClient } from './test/render';
import { setupBffServer } from './test/setup-msw';
import { SessionProvider } from '@konnectere/auth-web';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { ThemeProvider } from '@konnectere/ui';

setupBffServer();

describe('manifest crmModule', () => {
  it('cumple el contrato KonnectereModule: id, basePath, rutas relativas y permisos', () => {
    expect(() => moduleSchema.parse(crmModule)).not.toThrow();
    expect(crmModule).toMatchObject({ id: 'crm', basePath: '/crm', displayName: 'CRM' });
    const paths = crmModule.routes.private.map((r) => r.path ?? '(index)');
    expect(paths).toEqual([
      '(index)',
      'companies',
      'companies/:id',
      'contacts',
      'contacts/:id',
      'deals',
      'activities',
      'settings/pipelines',
    ]);
    expect(paths.every((p) => !p.startsWith('/'))).toBe(true);
    expect(crmModule.routes.public).toBeUndefined();
    expect(crmModule.permissions).toContain('crm:pipelines.write');
  });

  it('cada ítem de navegación declara su permiso y apunta bajo /crm', () => {
    const items = crmModule.navigation[0]?.children ?? [];
    expect(items.map((i) => [i.id, i.permission])).toEqual([
      ['crm-dashboard', 'crm:deals.read'],
      ['crm-companies', 'crm:companies.read'],
      ['crm-contacts', 'crm:contacts.read'],
      ['crm-deals', 'crm:deals.read'],
      ['crm-activities', 'crm:activities.read'],
      ['crm-pipelines', 'crm:pipelines.write'],
    ]);
    expect(items.every((i) => i.path.startsWith('/crm'))).toBe(true);
  });

  it('init guarda el cliente http y el locale', async () => {
    const calls: string[] = [];
    await crmModule.init?.({
      http: {
        baseUrl: '/api/crm/v1',
        get: async (p: string) => (calls.push(p), { items: [], nextCursor: null }),
      } as never,
      env: {},
      events: { emit: () => undefined, on: () => () => undefined } as never,
      session: { current: () => null, can: () => false, subscribe: () => () => undefined },
      i18n: { locale: 'en' },
    });
    const { getCrmClient } = await import('./api/default-client');
    await getCrmClient().companies.list();
    expect(calls).toEqual(['/companies']);
    const { setModuleHttp } = await import('./api/default-client');
    const { setLocale } = await import('./i18n/i18n');
    setModuleHttp(undefined);
    setLocale(undefined);
  });

  it('init reconstruye la navegación según ctx.i18n.locale', async () => {
    const ctx = {
      http: { baseUrl: '/api/crm/v1', get: async () => ({}) } as never,
      env: {},
      events: { emit: () => undefined, on: () => () => undefined } as never,
      session: { current: () => null, can: () => false, subscribe: () => () => undefined },
    };
    await crmModule.init?.({ ...ctx, i18n: { locale: 'en' } });
    expect(crmModule.navigation[0]?.children?.[0]?.label).toBe('Dashboard');
    expect(crmModule.navigation[0]?.children?.[1]?.label).toBe('Companies');
    await crmModule.init?.(ctx);
    expect(crmModule.navigation[0]?.children?.[0]?.label).toBe('Panel');
    const { setModuleHttp } = await import('./api/default-client');
    const { setLocale } = await import('./i18n/i18n');
    setModuleHttp(undefined);
    setLocale(undefined);
  });
});

function mount(route: string) {
  const router = createMemoryRouter([{ path: '/crm', children: crmModule.routes.private }], {
    initialEntries: [route],
  });
  return render(
    <ThemeProvider disablePersistence>
      <QueryClientProvider client={makeQueryClient()}>
        <SessionProvider refetchInterval={false}>
          <RouterProvider router={router} />
        </SessionProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe('guardas de ruta (RequirePermission)', () => {
  it('con el permiso la ruta renderiza su pantalla', async () => {
    mount('/crm/companies');
    expect(await screen.findByRole('heading', { name: 'Empresas' })).toBeInTheDocument();
  });

  it('sin el permiso de lectura muestra acceso denegado en lugar de la pantalla', async () => {
    db.session = makeSession(['crm:contacts.read']);
    mount('/crm/companies');
    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Empresas' })).not.toBeInTheDocument();
  });

  it('la configuración de pipelines exige crm:pipelines.write', async () => {
    db.session = makeSession(['crm:deals.read']);
    mount('/crm/settings/pipelines');
    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
  });

  it('sin sesión redirige al login (RequireAuth)', async () => {
    db.session = null;
    const router = createMemoryRouter(
      [
        { path: '/crm', children: crmModule.routes.private },
        { path: '/auth/login', element: <p>login</p> },
      ],
      { initialEntries: ['/crm/deals'] },
    );
    render(
      <ThemeProvider disablePersistence>
        <QueryClientProvider client={makeQueryClient()}>
          <SessionProvider refetchInterval={false}>
            <RouterProvider router={router} />
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByText('login')).toBeInTheDocument();
    expect(router.state.location.search).toContain('returnTo=%2Fcrm%2Fdeals');
  });
});
