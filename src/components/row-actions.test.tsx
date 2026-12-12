import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../test/render';
import { stageBadgeVariant } from './bits';
import { DeleteConfirm, RowActions } from './row-actions';

describe('RowActions', () => {
  it('no renderiza nada sin permiso de escritura', () => {
    renderWithProviders(
      <RowActions canWrite={false} name="Acme" onEdit={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('dispara editar y eliminar con etiquetas accesibles', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    renderWithProviders(<RowActions canWrite name="Acme" onEdit={onEdit} onDelete={onDelete} />);
    await user.click(screen.getByRole('button', { name: 'Editar Acme' }));
    await user.click(screen.getByRole('button', { name: 'Eliminar Acme' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe('DeleteConfirm', () => {
  it('elimina el registro y cierra al confirmar', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    renderWithProviders(
      <DeleteConfirm
        target={{ name: 'Acme' }}
        label={(row) => row.name}
        onClose={onClose}
        onDelete={onDelete}
      />,
    );
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    expect(onDelete).toHaveBeenCalledWith({ name: 'Acme' });
    expect(onClose).toHaveBeenCalled();
  });

  it('no abre el diálogo sin registro', () => {
    renderWithProviders(
      <DeleteConfirm target={undefined} label={() => ''} onClose={vi.fn()} onDelete={vi.fn()} />,
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('stageBadgeVariant', () => {
  it('mapea el tipo de etapa a la variante del badge', () => {
    expect(stageBadgeVariant('WON')).toBe('success');
    expect(stageBadgeVariant('LOST')).toBe('destructive');
    expect(stageBadgeVariant('OPEN')).toBe('secondary');
  });
});
