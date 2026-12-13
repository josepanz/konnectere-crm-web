import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { db, makeActivity, makeSession } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { ActivitiesPage } from './activities-page';

setupBffServer();

const day = 86_400_000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();

describe('ActivitiesPage', () => {
  it('filtra pendientes, vencidas, hoy, próximas y completadas', async () => {
    db.activities = [
      makeActivity(1, { subject: 'Vencida uno', dueAt: iso(-2 * day) }),
      makeActivity(2, { subject: 'Próxima uno', dueAt: iso(3 * day) }),
      makeActivity(3, { subject: 'Hecha uno', completedAt: iso(-day) }),
      makeActivity(4, { subject: 'Hoy uno', dueAt: iso(60_000) }),
    ];
    const user = userEvent.setup();
    renderWithProviders(<ActivitiesPage />);
    expect(await screen.findByText('Vencida uno')).toBeInTheDocument();
    expect(screen.queryByText('Hecha uno')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Vencidas' }));
    await waitFor(() => expect(screen.queryByText('Próxima uno')).not.toBeInTheDocument());
    expect(screen.getByText('Vencida uno')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Próximas' }));
    expect(await screen.findByText('Próxima uno')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Completadas' }));
    expect(await screen.findByText('Hecha uno')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Hoy' }));
    expect(await screen.findByText('Hoy uno')).toBeInTheDocument();
  });

  it('completa inline y la actividad sale de pendientes', async () => {
    db.activities = [makeActivity(1, { subject: 'Llamar a Ana', dueAt: iso(day) })];
    const user = userEvent.setup();
    renderWithProviders(<ActivitiesPage />);
    await user.click(await screen.findByRole('checkbox', { name: 'Completar "Llamar a Ana"' }));
    await waitFor(() => expect(db.activities[0]?.completedAt).not.toBeNull());
    await waitFor(() => expect(screen.queryByText('Llamar a Ana')).not.toBeInTheDocument());
    expect(await screen.findByText('Nada para mostrar con este filtro.')).toBeInTheDocument();
  });

  it('409 al completar: diálogo de conflicto y recarga', async () => {
    db.activities = [makeActivity(1, { subject: 'Tarea' })];
    db.conflictOnce.add('activities');
    const user = userEvent.setup();
    renderWithProviders(<ActivitiesPage />);
    await user.click(await screen.findByRole('checkbox', { name: 'Completar "Tarea"' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Recargar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('un error que no es 409 al completar se muestra y no queda sin capturar', async () => {
    const { server, problem } = await import('../test/bff');
    const { http } = await import('msw');
    db.activities = [makeActivity(1, { subject: 'Tarea' })];
    server.use(
      http.patch('/api/crm/v1/activities/:id', () =>
        problem(500, 'Error', { detail: 'Falla del servidor' }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<ActivitiesPage />);
    await user.click(await screen.findByRole('checkbox', { name: 'Completar "Tarea"' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falla del servidor');
  });

  it('crea una actividad', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ActivitiesPage />);
    await user.click(await screen.findByRole('button', { name: 'Nueva actividad' }));
    await user.type(await screen.findByLabelText('Asunto'), 'Reunión de cierre');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(
        db.calls.some((c) => c.startsWith('POST activities') && c.includes('Reunión de cierre')),
      ).toBe(true),
    );
  });

  it('sólo lectura: sin crear ni completar', async () => {
    db.session = makeSession(['crm:activities.read']);
    db.activities = [makeActivity(1, { subject: 'Preparar informe' })];
    renderWithProviders(<ActivitiesPage />);
    expect(await screen.findByText('Preparar informe')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva actividad' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Completar "Preparar informe"' })).toBeDisabled();
  });

  it('carga más con el cursor', async () => {
    db.activities = Array.from({ length: 30 }, (_, i) =>
      makeActivity(i + 1, { subject: `Tarea ${i + 1}` }),
    );
    const user = userEvent.setup();
    renderWithProviders(<ActivitiesPage />);
    expect(await screen.findByText('Tarea 1')).toBeInTheDocument();
    expect(screen.queryByText('Tarea 30')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByText('Tarea 30')).toBeInTheDocument();
  });
});
