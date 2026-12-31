import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db, makeActivity, makeCompany, makeContact, makeDeal, makeSession } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { CompanyDetailPage } from './company-detail-page';
import { ContactDetailPage } from './contact-detail-page';

setupBffServer();

describe('Detalle de empresa', () => {
  it('muestra datos, deals, actividades (completar) y línea de tiempo en tabs', async () => {
    db.companies = [
      makeCompany(1, { name: 'Acme', taxId: '800-1', website: 'https://acme.example.test' }),
    ];
    db.deals = [makeDeal(1, 1)];
    db.activities = [
      makeActivity(1, { subject: 'Llamar a Acme', companyId: 'c1' }),
      makeActivity(2, {
        subject: 'Etapa: A → B',
        companyId: 'c1',
        system: true,
        completedAt: '2026-12-01T10:00:00.000Z',
      }),
    ];
    const user = userEvent.setup();
    renderWithProviders(<CompanyDetailPage />, { route: '/companies/c1', path: '/companies/:id' });
    expect(await screen.findByText('800-1')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Oportunidades' }));
    expect(await screen.findByText('Oportunidad 1')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Actividades' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Completar "Llamar a Acme"' }));
    await waitFor(() => expect(db.activities[0]?.completedAt).not.toBeNull());

    await user.click(screen.getByRole('tab', { name: 'Línea de tiempo' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Línea de tiempo' });
    expect(await within(panel).findByText('Etapa: A → B')).toBeInTheDocument();
    expect(within(panel).getByText('Automática')).toBeInTheDocument();
    expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('edita la empresa desde el detalle y crea un deal con la empresa preseleccionada', async () => {
    db.companies = [makeCompany(1, { name: 'Acme' })];
    const user = userEvent.setup();
    renderWithProviders(<CompanyDetailPage />, { route: '/companies/c1', path: '/companies/:id' });
    await user.click(await screen.findByRole('button', { name: 'Editar' }));
    const name = await screen.findByLabelText('Nombre');
    await user.clear(name);
    await user.type(name, 'Acme Corp');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(db.companies[0]?.name).toBe('Acme Corp'));

    await user.click(screen.getByRole('tab', { name: 'Oportunidades' }));
    await user.click(await screen.findByRole('button', { name: 'Nueva oportunidad' }));
    await user.type(await screen.findByLabelText('Título'), 'Renovación');
    await user.type(screen.getByLabelText('Monto'), '500');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(
        db.calls.some((c) => c.startsWith('POST deals') && c.includes('"companyId":"c1"')),
      ).toBe(true),
    );
  });

  it('404 (inexistente o de otro usuario) muestra "no encontrado" sin reintento', async () => {
    renderWithProviders(<CompanyDetailPage />, {
      route: '/companies/nope',
      path: '/companies/:id',
    });
    expect(await screen.findByText('No encontramos este registro')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('sólo lectura oculta editar y los alta de deals y actividades', async () => {
    db.session = makeSession(['crm:companies.read']);
    db.companies = [makeCompany(1, { name: 'Acme', taxId: 'X-9' })];
    renderWithProviders(<CompanyDetailPage />, { route: '/companies/c1', path: '/companies/:id' });
    expect(await screen.findByText('X-9')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Oportunidades' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Actividades' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Línea de tiempo' })).toBeInTheDocument();
  });
});

describe('Detalle de contacto', () => {
  it('muestra datos con enlace a la empresa y su timeline', async () => {
    db.companies = [makeCompany(1)];
    db.contacts = [makeContact(1, { name: 'Ana Gómez', jobTitle: 'CTO' })];
    db.activities = [makeActivity(1, { subject: 'Reunión con Ana', contactId: 'k1' })];
    const user = userEvent.setup();
    renderWithProviders(<ContactDetailPage />, { route: '/contacts/k1', path: '/contacts/:id' });
    expect(await screen.findByText('CTO')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Empresa 1' })).toHaveAttribute(
      'href',
      '/crm/companies/c1',
    );
    await user.click(screen.getByRole('tab', { name: 'Línea de tiempo' }));
    expect(await screen.findByText('Reunión con Ana')).toBeInTheDocument();
  });

  it('edita el contacto', async () => {
    db.contacts = [makeContact(1, { name: 'Ana' })];
    const user = userEvent.setup();
    renderWithProviders(<ContactDetailPage />, { route: '/contacts/k1', path: '/contacts/:id' });
    await user.click(await screen.findByRole('button', { name: 'Editar' }));
    const phone = await screen.findByLabelText('Teléfono');
    await user.type(phone, '0981123456');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(db.contacts[0]?.phone).toBe('0981123456'));
  });
});

describe('Detalle de contacto inexistente o ajeno', () => {
  it('404 muestra "no encontrado"', async () => {
    db.contacts = [];
    renderWithProviders(<ContactDetailPage />, { route: '/contacts/p9', path: '/contacts/:id' });
    expect(await screen.findByText('No existe o no tenés acceso a él.')).toBeInTheDocument();
  });
});
