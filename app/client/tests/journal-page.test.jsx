import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import JournalPage from '../src/pages/JournalPage';
import { useAuth } from '../src/context/AuthContext';
import * as tradesApi from '../src/api/trades';

vi.mock('../src/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));
vi.mock('../src/api/trades');

beforeEach(() => {
  vi.clearAllMocks();
  useAuth.mockReturnValue({ logout: vi.fn() });
});

function renderJournal() {
  render(
    <MemoryRouter initialEntries={['/trades']}>
      <Routes>
        <Route path="/trades" element={<JournalPage />} />
        <Route path="/trades/:id" element={<div>Detalle del trade</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('JournalPage', () => {
  it('shows the empty state when there are no trades', async () => {
    tradesApi.listTrades.mockResolvedValue({ trades: [] });
    renderJournal();
    expect(await screen.findByText('Todavía no tienes trades registrados.')).toBeInTheDocument();
  });

  it('lists trades returned by the API', async () => {
    tradesApi.listTrades.mockResolvedValue({
      trades: [{ _id: '1', mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-20', sesion: 'NY AM', estado: 'aprobado', score: 100, resultado: '+2R' }],
    });
    renderJournal();
    expect(await screen.findByText('NQ LONG')).toBeInTheDocument();
  });

  it('creates a trade and navigates to its detail page', async () => {
    tradesApi.listTrades.mockResolvedValue({ trades: [] });
    tradesApi.createTrade.mockResolvedValue({ trade: { _id: 'new1' } });
    renderJournal();

    await screen.findByText('Todavía no tienes trades registrados.');
    fireEvent.click(screen.getByText('+ Nuevo trade'));
    fireEvent.change(screen.getByLabelText('Mercado'), { target: { value: 'NQ' } });
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-08-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }));

    await waitFor(() => expect(tradesApi.createTrade).toHaveBeenCalledWith({
      mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-20', sesion: 'NY AM',
    }));
    expect(await screen.findByText('Detalle del trade')).toBeInTheDocument();
  });

  it('shows only the error message when listTrades fails, not the empty-state text', async () => {
    tradesApi.listTrades.mockRejectedValue(new Error('No se pudo conectar con el servidor'));
    renderJournal();

    expect(await screen.findByText('No se pudo conectar con el servidor')).toBeInTheDocument();
    expect(screen.queryByText('Todavía no tienes trades registrados.')).not.toBeInTheDocument();
  });

  it('keeps the trades table visible when creating a trade fails', async () => {
    tradesApi.listTrades.mockResolvedValue({
      trades: [{ _id: '1', mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-20', sesion: 'NY AM', estado: 'aprobado', score: 100, resultado: '+2R' }],
    });
    tradesApi.createTrade.mockRejectedValue(new Error('No se pudo crear el trade'));
    renderJournal();

    expect(await screen.findByText('NQ LONG')).toBeInTheDocument();

    fireEvent.click(screen.getByText('+ Nuevo trade'));
    fireEvent.change(screen.getByLabelText('Mercado'), { target: { value: 'ES' } });
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-08-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear' }));

    expect(await screen.findByText('No se pudo crear el trade')).toBeInTheDocument();
    expect(screen.getByText('NQ LONG')).toBeInTheDocument();
  });
});
