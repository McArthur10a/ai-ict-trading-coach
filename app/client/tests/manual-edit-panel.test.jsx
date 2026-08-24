import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ManualEditPanel from '../src/components/ManualEditPanel';

describe('ManualEditPanel', () => {
  it('renders nothing when there is no next field', () => {
    const { container } = render(<ManualEditPanel nextField={null} onSave={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the current field name in the toggle button, not a field picker', () => {
    render(<ManualEditPanel nextField="entradaOTE" onSave={vi.fn()} />);
    expect(screen.getByText('Editar campo manualmente (Entrada OTE)')).toBeInTheDocument();
  });

  it('converts a boolean field selection to a real boolean before saving', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel nextField="smt" onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (SMT)'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'false' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('smt', false));
  });

  it('converts confluencias input to a real number before saving', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel nextField="confluencias" onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (Confluencias)'));
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('confluencias', 3));
  });

  it('saves a free-text field as the raw string', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel nextField="keyLevels" onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (Key Levels)'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'open de NY AM' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('keyLevels', 'open de NY AM'));
  });

  it('renders dailyBias as a value-select with the exact enum options', async () => {
    render(<ManualEditPanel nextField="dailyBias" onSave={vi.fn()} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (Daily Bias)'));
    const valueSelect = screen.getByRole('combobox');
    expect(screen.getByRole('option', { name: 'bullish' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'bearish' })).toBeInTheDocument();
    expect(valueSelect.tagName).toBe('SELECT');
  });

  it('saves the exact enum string for dailyBias when selected', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ManualEditPanel nextField="dailyBias" onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (Daily Bias)'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'bullish' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith('dailyBias', 'bullish'));
  });

  it('does not call onSave when submitted with no value chosen', async () => {
    const onSave = vi.fn();
    render(<ManualEditPanel nextField="keyLevels" onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (Key Levels)'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText(/selecciona o escribe un valor/i)).toBeInTheDocument();
  });

  it('does not call onSave when a boolean field is left on the unselected placeholder', async () => {
    const onSave = vi.fn();
    render(<ManualEditPanel nextField="sweepLiquidez" onSave={onSave} />);

    fireEvent.click(screen.getByText('Editar campo manualmente (Sweep de Liquidez)'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(onSave).not.toHaveBeenCalled();
    expect(await screen.findByText(/selecciona o escribe un valor/i)).toBeInTheDocument();
  });
});
