import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db, makeContact, makeSession } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { ContactsPage } from './contacts-page';

setupBffServer();

const csv = () =>
  new File(['name,email\nAna,ana@example.test\n,x@example.test'], 'contactos.csv', {
    type: 'text/csv',
  });

describe('ContactsPage', () => {
  it('lista, crea un contacto y expone el export', async () => {
    db.contacts = [makeContact(1)];
    const user = userEvent.setup();
    renderWithProviders(<ContactsPage />);
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Contacto 1' })).toBeInTheDocument(),
    );
    expect(screen.getByRole('link', { name: 'Exportar CSV' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/crm/v1/contacts/export'),
    );

    await user.click(screen.getByRole('button', { name: 'Nuevo contacto' }));
    await user.type(await screen.findByLabelText('Nombre'), 'Beto');
    await user.type(screen.getByLabelText('Correo'), 'no-es-correo');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Correo inválido.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Correo'));
    await user.type(screen.getByLabelText('Correo'), 'beto@example.test');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('link', { name: 'Beto' })).toBeInTheDocument();
  });

  it('import CSV: muestra el reporte con los errores por fila', async () => {
    db.importResponse = Response.json({
      total: 2,
      created: 1,
      updated: 0,
      unchanged: 0,
      failed: 1,
      errors: [{ row: 3, field: 'name', message: 'name es obligatorio' }],
      errorsTruncated: true,
    });
    const user = userEvent.setup();
    renderWithProviders(<ContactsPage />);
    await user.click(await screen.findByRole('button', { name: 'Importar CSV' }));
    const dialog = await screen.findByRole('dialog');
    await user.upload(within(dialog).getByTestId('import-file'), csv());
    await user.click(within(dialog).getByRole('button', { name: 'Importar' }));
    const report = await screen.findByTestId('import-report');
    expect(
      within(report).getByText('2 filas: 1 creadas, 0 actualizadas, 0 sin cambios'),
    ).toBeInTheDocument();
    expect(within(report).getByText('1 filas con errores')).toBeInTheDocument();
    expect(within(report).getByText('name es obligatorio')).toBeInTheDocument();
    expect(within(report).getByText('3')).toBeInTheDocument();
    expect(within(report).getByText('Se muestran sólo los primeros errores.')).toBeInTheDocument();
    expect(db.calls.some((c) => c.startsWith('IMPORT text/csv'))).toBe(true);
  });

  it('import CSV: archivo demasiado grande (413) y error genérico', async () => {
    db.importResponse = Response.json(
      { title: 'Payload Too Large', status: 413 },
      { status: 413, headers: { 'Content-Type': 'application/problem+json' } },
    );
    const user = userEvent.setup();
    renderWithProviders(<ContactsPage />);
    await user.click(await screen.findByRole('button', { name: 'Importar CSV' }));
    const dialog = await screen.findByRole('dialog');
    await user.upload(within(dialog).getByTestId('import-file'), csv());
    await user.click(within(dialog).getByRole('button', { name: 'Importar' }));
    expect(await within(dialog).findByText('El archivo es demasiado grande.')).toBeInTheDocument();
  });

  it('sin crm:import.write no se ofrece importar; sin contacts.write no se crea ni edita', async () => {
    db.session = makeSession(['crm:contacts.read']);
    db.contacts = [makeContact(1)];
    renderWithProviders(<ContactsPage />);
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Contacto 1' })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Importar CSV' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo contacto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar|Eliminar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Exportar CSV' })).toBeInTheDocument();
  });

  it('elimina un contacto', async () => {
    db.contacts = [makeContact(1)];
    const user = userEvent.setup();
    renderWithProviders(<ContactsPage />);
    await user.click(await screen.findByRole('button', { name: 'Eliminar Contacto 1' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }),
    );
    await waitFor(() => expect(db.contacts).toHaveLength(0));
  });
});
