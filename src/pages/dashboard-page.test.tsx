import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { db } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { DashboardPage } from './dashboard-page';

setupBffServer();

describe('DashboardPage', () => {
  it('muestra KPIs y el embudo por etapa con montos por moneda', async () => {
    db.dashboard = {
      pipeline: { id: 'p1', name: 'Ventas' },
      stages: [
        {
          id: 's1',
          name: 'Prospecto',
          position: 0,
          kind: 'OPEN',
          count: 4,
          amounts: [{ currency: 'USD', amount: '4000.00' }],
        },
        {
          id: 's2',
          name: 'Propuesta',
          position: 1,
          kind: 'OPEN',
          count: 2,
          amounts: [
            { currency: 'USD', amount: '3000.00' },
            { currency: 'EUR', amount: '500.00' },
          ],
        },
        { id: 's3', name: 'Ganado', position: 2, kind: 'WON', count: 0, amounts: [] },
      ],
      openDeals: 6,
      weighted: [{ currency: 'USD', amount: '2500.50' }],
      wonThisMonth: { count: 1, amounts: [{ currency: 'USD', amount: '700.00' }] },
      overdueActivities: 3,
    };
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Oportunidades abiertas')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText(/2500,50/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '3' })).toHaveAttribute('href', '/crm/activities');
    const funnel = screen.getByRole('list', { name: 'Embudo de ventas' });
    expect(within(funnel).getAllByRole('listitem')).toHaveLength(3);
    expect(within(screen.getByTestId('funnel-s2')).getByText(/500,00/)).toBeInTheDocument();
  });

  it('sin pipeline muestra el estado vacío; con error permite reintentar', async () => {
    db.dashboard = {
      pipeline: null,
      stages: [],
      openDeals: 0,
      weighted: [],
      wonThisMonth: { count: 0, amounts: [] },
      overdueActivities: 0,
    };
    const { unmount } = renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('No hay pipeline configurado')).toBeInTheDocument();
    unmount();
    db.dashboardStatus = 500;
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
