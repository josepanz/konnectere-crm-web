import { SessionProvider } from '@konnectere/auth-web';
import { I18nProvider, ThemeProvider } from '@konnectere/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

export function makeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

export interface RenderOptions {
  route?: string;
  /** Patrón de ruta del elemento (por defecto `*`). */
  path?: string;
  /** Idioma del `I18nProvider` (por defecto `es`). */
  locale?: string;
}

/** Monta providers reales (Theme, Query, Router, Session de auth-web) y una sonda de ubicación. */
export function renderWithProviders(ui: ReactElement, options: RenderOptions = {}): RenderResult {
  return render(
    <ThemeProvider disablePersistence>
      <I18nProvider locale={options.locale ?? 'es'} disablePersistence>
        <QueryClientProvider client={makeQueryClient()}>
          <MemoryRouter initialEntries={[options.route ?? '/']}>
            <SessionProvider refetchInterval={false}>
              <Routes>
                <Route path={options.path ?? '*'} element={ui} />
              </Routes>
              <LocationProbe />
            </SessionProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}
