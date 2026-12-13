import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, makeDeal, makeSession } from '../test/bff';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { DealsPage } from './deals-page';

setupBffServer();

/** jsdom no mide layout: cada columna ocupa 300px según su índice, así dnd-kit puede resolver colisiones. */
function mockLayout() {
  const original = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.hasAttribute('data-column-index')) return original.call(this);
    const left = Number(this.getAttribute('data-column-index')) * 300;
    return {
      x: left,
      y: 0,
      left,
      top: 0,
      right: left + 280,
      bottom: 400,
      width: 280,
      height: 400,
      toJSON: () => ({}),
    } as DOMRect;
  });
}

beforeEach(() => {
  db.deals = [makeDeal(1, 0), makeDeal(2, 1)];
});
afterEach(() => vi.restoreAllMocks());

describe('DealsPage - kanban', () => {
  it('muestra una columna por etapa con sus deals y totales', async () => {
    renderWithProviders(<DealsPage />);
    const prospecto = await screen.findByRole('region', { name: 'Prospecto' });
    expect(within(prospecto).getByText('Oportunidad 1')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Propuesta' })).getByText('Oportunidad 2'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Ganado' })).getByText('Sin oportunidades'),
    ).toBeInTheDocument();
  });

  it('mover con el teclado (Espacio, flecha derecha, Espacio) llama a PATCH /deals/:id/stage y registra la actividad', async () => {
    mockLayout();
    renderWithProviders(<DealsPage />);
    const card = await screen.findByTestId('deal-card-d1');
    await waitFor(() => expect(card).toHaveAttribute('aria-roledescription'));
    card.focus();
    fireEvent.keyDown(card, { code: 'Space', key: ' ' });
    await waitFor(() =>
      expect(document.body.textContent).toMatch(
        /Tomaste "Oportunidad 1"|"Oportunidad 1" está sobre/,
      ),
    );
    fireEvent.keyDown(card, { code: 'ArrowRight', key: 'ArrowRight' });
    fireEvent.keyDown(card, { code: 'Space', key: ' ' });
    await waitFor(() => expect(db.calls).toContain('MOVE d1 -> s2 v1'));
    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: 'Propuesta' })).getByText('Oportunidad 1'),
      ).toBeInTheDocument(),
    );
    expect(
      db.activities.some((a) => a.system && a.subject === 'Etapa: Prospecto → Propuesta'),
    ).toBe(true);
  });

  it('Esc cancela el movimiento sin llamar al BFF', async () => {
    mockLayout();
    renderWithProviders(<DealsPage />);
    const card = await screen.findByTestId('deal-card-d1');
    await waitFor(() => expect(card).toHaveAttribute('aria-roledescription'));
    card.focus();
    fireEvent.keyDown(card, { code: 'Space', key: ' ' });
    await waitFor(() => expect(document.body.textContent).toMatch(/Tomaste|está sobre/));
    fireEvent.keyDown(card, { code: 'ArrowRight', key: 'ArrowRight' });
    fireEvent.keyDown(card, { code: 'Escape', key: 'Escape' });
    await waitFor(() => expect(document.body.textContent).toContain('cancelado'));
    expect(db.calls.some((c) => c.startsWith('MOVE'))).toBe(false);
  });

  it('alternativa sin arrastre: selector "Mover a"', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DealsPage />);
    await user.click(await screen.findByRole('combobox', { name: 'Mover "Oportunidad 1" a' }));
    await user.click(await screen.findByRole('option', { name: 'Ganado' }));
    await waitFor(() => expect(db.calls).toContain('MOVE d1 -> s3 v1'));
  });

  it('409 al mover: revierte la tarjeta y muestra el diálogo de conflicto', async () => {
    db.conflictOnce.add('deals');
    const user = userEvent.setup();
    renderWithProviders(<DealsPage />);
    await user.click(await screen.findByRole('combobox', { name: 'Mover "Oportunidad 1" a' }));
    await user.click(await screen.findByRole('option', { name: 'Propuesta' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Otro usuario modificó este registro')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Recargar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(
      within(await screen.findByRole('region', { name: 'Prospecto' })).getByText('Oportunidad 1'),
    ).toBeInTheDocument();
  });

  it('sólo lectura: sin permiso de escritura no hay selector, edición ni creación', async () => {
    db.session = makeSession(['crm:deals.read']);
    renderWithProviders(<DealsPage />);
    expect(await screen.findByText('Oportunidad 1')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Mover/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva oportunidad' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.getByTestId('deal-card-d1')).not.toHaveAttribute('aria-roledescription');
  });

  it('un error 500 del tablero no se presenta como "sin pipeline"', async () => {
    const { server, problem } = await import('../test/bff');
    const { http } = await import('msw');
    server.use(http.get('/api/crm/v1/deals/board', () => problem(500, 'Error')));
    renderWithProviders(<DealsPage />);
    expect(await screen.findByText('No pudimos cargar los datos.')).toBeInTheDocument();
    expect(screen.queryByText('No hay pipeline configurado')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('sin pipelines muestra el estado vacío', async () => {
    db.pipelines = [];
    renderWithProviders(<DealsPage />);
    expect(await screen.findByText('No hay pipeline configurado')).toBeInTheDocument();
  });
});

describe('DealsPage - tabla y formulario', () => {
  it('vista tabla con montos formateados por moneda y alta de deal', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DealsPage />);
    await user.click(await screen.findByRole('tab', { name: 'Tabla' }));
    expect(await screen.findByText(/1000,00/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nueva oportunidad' }));
    await user.type(await screen.findByLabelText('Título'), 'Licencias anuales');
    await user.type(screen.getByLabelText('Monto'), '1234,5');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(
        db.calls.some((c) => c.startsWith('POST deals') && c.includes('"amount":"1234.5"')),
      ).toBe(true),
    );
  });

  it('409 al editar un deal abre el diálogo de conflicto', async () => {
    db.conflictOnce.add('deals');
    const user = userEvent.setup();
    renderWithProviders(<DealsPage />);
    await user.click(await screen.findByRole('tab', { name: 'Tabla' }));
    await user.click(await screen.findByRole('button', { name: 'Editar Oportunidad 1' }));
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
  });
});
