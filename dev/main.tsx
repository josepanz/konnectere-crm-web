import {
  authModule,
  createSessionReader,
  RequireAuth,
  SessionProvider,
  useSession,
} from '@konnectere/auth-web';
import { createEventBus, createFetchHttpClient } from '@konnectere/contracts';
import { Button, I18nProvider, LocaleSwitcher, ThemeProvider, Toaster } from '@konnectere/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Link, Outlet, RouterProvider, type RouteObject } from 'react-router';
import { crmModule } from '../src';
import './styles.css';

const queryClient = new QueryClient();
const events = createEventBus();
const session = createSessionReader(queryClient);
void authModule.init?.({
  http: createFetchHttpClient({ moduleId: 'auth' }),
  env: {},
  events,
  session,
});
void crmModule.init?.({
  http: createFetchHttpClient({ moduleId: 'crm' }),
  env: {},
  events,
  session,
});

function Layout() {
  const { status, session: current, logout, hasPermission } = useSession();
  const links = crmModule.navigation[0]?.children ?? [];
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-4 border-b border-border p-3 text-sm">
        {links
          .filter((item) => hasPermission(item.permission ?? []))
          .map((item) => (
            <Link key={item.id} to={item.path}>
              {item.label}
            </Link>
          ))}
        <LocaleSwitcher className="ml-auto" />
        <span className="text-muted-foreground">
          {status === 'authenticated' ? current?.username : status}
        </span>
        {status === 'authenticated' ? (
          <Button size="sm" variant="outline" onClick={() => void logout()}>
            Salir
          </Button>
        ) : (
          <Link to="/auth/login">Ingresar</Link>
        )}
      </header>
      <Outlet />
      <Toaster />
    </div>
  );
}

const authRoutes: RouteObject[] = [
  ...(authModule.routes.public ?? []),
  ...authModule.routes.private,
];

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { path: authModule.basePath.slice(1), children: authRoutes },
      {
        path: crmModule.basePath.slice(1),
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: crmModule.routes.private,
      },
      {
        index: true,
        element: (
          <RequireAuth>
            <Link to="/crm">Ir al CRM</Link>
          </RequireAuth>
        ),
      },
    ],
  },
]);

const root = document.getElementById('root');
if (!root) throw new Error('#root no encontrado');
createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider onLoggedOut={() => void router.navigate('/auth/logged-out')}>
            <RouterProvider router={router} />
          </SessionProvider>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
