import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db, makeCompany, makeSession } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { CompaniesPage } from './companies-page';

setupBffServer();

describe('CompaniesPage', () => {
  it('lista empresas con búsqueda, y estado vacío', async () => {
    db.companies = [makeCompany(1), makeCompany(2, { name: 'Globex' })];
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Empresa 1' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Globex' })).toBeInTheDocument();
    });
    await user.type(screen.getByPlaceholderText('Buscar…'), 'glo');
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Empresa 1' })).not.toBeInTheDocument(),
    );
    await user.clear(screen.getByPlaceholderText('Buscar…'));
    await user.type(screen.getByPlaceholderText('Buscar…'), 'zzz');
    expect(await screen.findByText('Todavía no hay empresas')).toBeInTheDocument();
  });

  it('crea una empresa y la muestra', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await user.click(await screen.findByRole('button', { name: 'Nueva empresa' }));
    await user.type(await screen.findByLabelText('Nombre'), 'Initech');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('link', { name: 'Initech' })).toBeInTheDocument();
    expect(db.calls).toContain('POST companies');
  });

  it('valida el formulario antes de enviar', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await user.click(await screen.findByRole('button', { name: 'Nueva empresa' }));
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Este campo es obligatorio.')).toBeInTheDocument();
    expect(db.calls).not.toContain('POST companies');
  });

  it('409 al editar: muestra "otro usuario modificó este registro" y recarga con los datos actuales', async () => {
    db.companies = [makeCompany(1)];
    db.conflictOnce.add('companies');
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await user.click(await screen.findByRole('button', { name: 'Editar Empresa 1' }));
    const name = await screen.findByLabelText('Nombre');
    await user.clear(name);
    await user.type(name, 'Cambio local');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Otro usuario modificó este registro')).toBeInTheDocument();
    // Otro usuario cambió el registro en el servidor.
    const stored = db.companies[0];
    if (stored) Object.assign(stored, { name: 'Versión del servidor', version: 2 });
    await user.click(within(dialog).getByRole('button', { name: 'Recargar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(await screen.findByLabelText('Nombre')).toHaveValue('Versión del servidor');
    // Con la versión nueva el guardado ya pasa.
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(db.calls.filter((c) => c.startsWith('PATCH companies/c1'))).toHaveLength(2),
    );
  });

  it('elimina con confirmación', async () => {
    db.companies = [makeCompany(1)];
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar Empresa 1' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(db.companies).toHaveLength(0));
  });

  it('el borrado envía If-Match con la versión del registro', async () => {
    const { server } = await import('../test/bff');
    const { http, HttpResponse } = await import('msw');
    db.companies = [makeCompany(1)];
    let ifMatch: string | null = null;
    server.use(
      http.delete('/api/crm/v1/companies/:id', ({ request }) => {
        ifMatch = request.headers.get('if-match');
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar Empresa 1' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(ifMatch).toBe(`"${db.companies[0]?.version}"`));
  });

  it('si el borrado falla el diálogo queda abierto con el motivo', async () => {
    const { server } = await import('../test/bff');
    const { http } = await import('msw');
    const { problem } = await import('../test/bff');
    db.companies = [makeCompany(1)];
    server.use(
      http.delete('/api/crm/v1/companies/:id', () =>
        problem(409, 'Conflicto', { detail: 'La empresa tiene deals abiertos' }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<CompaniesPage />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar Empresa 1' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    expect(await within(dialog).findByText('La empresa tiene deals abiertos')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('sin permiso de escritura se ocultan crear, editar y eliminar', async () => {
    db.session = makeSession(['crm:companies.read']);
    db.companies = [makeCompany(1)];
    renderWithProviders(<CompaniesPage />);
    expect(await screen.findByRole('link', { name: 'Empresa 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva empresa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar/ })).not.toBeInTheDocument();
  });

  it('error de carga muestra el estado de error', async () => {
    const { server } = await import('../test/bff');
    const { http, HttpResponse } = await import('msw');
    server.use(
      http.get('/api/crm/v1/companies', () =>
        HttpResponse.json({ title: 'x', status: 500 }, { status: 500 }),
      ),
    );
    renderWithProviders(<CompaniesPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
  });
});
