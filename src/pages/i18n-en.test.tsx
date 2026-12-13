import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db, makeContact } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { ContactsPage } from './contacts-page';
import { DashboardPage } from './dashboard-page';

setupBffServer();

describe('páginas de crm en inglés', () => {
  it('contactos: textos, validación y exportación localizados', async () => {
    db.contacts = [makeContact(1)];
    const user = userEvent.setup();
    renderWithProviders(<ContactsPage />, { locale: 'en' });
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Contacto 1' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { name: 'Contacts' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Export CSV' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New contact' }));
    await user.type(await screen.findByLabelText('Name'), 'Beto');
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Invalid email.')).toBeInTheDocument();
  });

  it('panel: etiquetas y montos con el formato del idioma', async () => {
    db.dashboard = {
      pipeline: { id: 'p1', name: 'Sales' },
      stages: [
        {
          id: 's1',
          name: 'Lead',
          position: 0,
          kind: 'OPEN',
          count: 4,
          amounts: [{ currency: 'USD', amount: '4000.00' }],
        },
      ],
      openDeals: 4,
      weighted: [{ currency: 'USD', amount: '2500.50' }],
      wonThisMonth: { count: 0, amounts: [] },
      overdueActivities: 0,
    };
    renderWithProviders(<DashboardPage />, { locale: 'en' });
    expect(await screen.findByText('Open deals')).toBeInTheDocument();
    expect(screen.getByText('$2,500.50')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Sales funnel' })).toBeInTheDocument();
    expect(screen.getByLabelText('4 deals')).toBeInTheDocument();
  });
});
