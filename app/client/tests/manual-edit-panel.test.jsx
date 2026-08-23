import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ManualEditPanel from '../src/components/ManualEditPanel';

describe('ManualEditPanel', () => {
  it('converts a boolean field selection to a real boolean before saving', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente'));
    fireEvent.change(screen.getByDisplayValue('Daily Bias'), { target: { value: 'smt' } });
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'false' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('smt', false));
  });

  it('converts confluencias input to a real number before saving', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente'));
    fireEvent.change(screen.getByDisplayValue('Daily Bias'), { target: { value: 'confluencias' } });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('confluencias', 3));
  });

  it('does not call onSave when submitted with no value chosen', async () => {
    const onSave = vi.fn();
    render(<ManualEditPanel onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText(/selecciona o escribe un valor/i)).toBeInTheDocument();
  });

  it('does not call onSave when a boolean field is left on the unselected placeholder', async () => {
    const onSave = vi.fn();
    render(<ManualEditPanel onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente'));
    fireEvent.change(screen.getByDisplayValue('Daily Bias'), { target: { value: 'sweepLiquidez' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText(/selecciona o escribe un valor/i)).toBeInTheDocument();
  });

  it('renders dailyBias as a value-select with the exact enum options', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente'));
    // dailyBias is the default-selected field already, so its value-select should render.
    const selects = screen.getAllByRole('combobox');
    expect(selects).toHaveLength(2);
    const valueSelect = selects[1];
    expect(screen.getByRole('option', { name: 'bullish' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'bearish' })).toBeInTheDocument();
    expect(valueSelect.tagName).toBe('SELECT');
  });

  it('saves the exact enum string for dailyBias when selected', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente'));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'bullish' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('dailyBias', 'bullish'));
  });
});
