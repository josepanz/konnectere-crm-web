import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db, makeDeal, makeSession } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { PipelinesPage } from './pipelines-page';

setupBffServer();

describe('PipelinesPage', () => {
  it('reordena etapas con los botones y persiste el orden', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PipelinesPage />);
    await user.click(await screen.findByRole('button', { name: 'Bajar la etapa Prospecto' }));
    await waitFor(() => expect(db.calls).toContain('PUT order s2,s1,s3'));
    await waitFor(() => {
      const names = within(screen.getByRole('list', { name: 'Etapas' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent ?? '');
      expect(names[0]).toContain('Propuesta');
    });
    expect(screen.getByRole('button', { name: 'Subir la etapa Propuesta' })).toBeDisabled();
  });

  it('agrega y edita una etapa; 409 al editar abre el conflicto', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PipelinesPage />);
    await user.click(await screen.findByRole('button', { name: 'Agregar etapa' }));
    await user.type(await screen.findByLabelText('Nombre'), 'Negociación');
    await user.clear(screen.getByLabelText('Probabilidad por defecto (%)'));
    await user.type(screen.getByLabelText('Probabilidad por defecto (%)'), '80');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Negociación')).toBeInTheDocument();

    db.conflictOnce.add('stages');
    const row = screen.getByText('Prospecto').closest('li') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });

  it('no deja eliminar una etapa con deals (409) y muestra el motivo', async () => {
    db.deals = [makeDeal(1, 0)];
    const user = userEvent.setup();
    renderWithProviders(<PipelinesPage />);
    const row = (await screen.findByText('Prospecto')).closest('li') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Eliminar' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }),
    );
    expect(
      await screen.findByText('La etapa tiene deals; muévalos antes de eliminarla'),
    ).toBeInTheDocument();
  });

  it('elimina una etapa vacía, crea un pipeline y cambia el default', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PipelinesPage />);
    const row = (await screen.findByText('Ganado')).closest('li') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Eliminar' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }),
    );
    await waitFor(() => expect(screen.queryByText('Ganado')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Nuevo pipeline' }));
    await user.click(await screen.findByRole('tab', { name: 'Pipeline 2' }));
    await user.click(screen.getByRole('button', { name: 'Usar como pipeline por defecto' }));
    await waitFor(() =>
      expect(
        db.calls.some((c) => c.startsWith('PATCH pipelines') && c.includes('"isDefault":true')),
      ).toBe(true),
    );
  });

  it('sin crm:pipelines.write es de sólo lectura', async () => {
    db.session = makeSession(['crm:deals.read']);
    renderWithProviders(<PipelinesPage />);
    expect(await screen.findByText('Prospecto')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar etapa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bajar la etapa/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo pipeline' })).not.toBeInTheDocument();
  });

  it('sin pipelines muestra el estado vacío', async () => {
    db.pipelines = [];
    renderWithProviders(<PipelinesPage />);
    expect(await screen.findByText('No hay pipelines')).toBeInTheDocument();
  });
});
