import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import TradePage from '../src/pages/TradePage';
import * as tradesApi from '../src/api/trades';

vi.mock('../src/api/trades');

function renderTradePage(id = 't1') {
  render(
    <MemoryRouter initialEntries={[`/trades/${id}`]}>
      <Routes>
        <Route path="/trades/:id" element={<TradePage />} />
        <Route path="/trades" element={<div>Journal</div>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TradePage', () => {
  it('renders the checklist and an active chat input for an in-progress trade', async () => {
    tradesApi.getTrade.mockResolvedValue({
      trade: { _id: 't1', mercado: 'NQ', direccion: 'LONG', estado: 'en_progreso', checklist: {}, chatLog: [] },
    });
    renderTradePage();

    expect(await screen.findByText('NQ LONG')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Escribe tu respuesta...')).toBeInTheDocument();
  });

  it('sends a chat message and updates the checklist from the response', async () => {
    tradesApi.getTrade.mockResolvedValue({
      trade: { _id: 't1', mercado: 'NQ', direccion: 'LONG', estado: 'en_progreso', checklist: {}, chatLog: [] },
    });
    tradesApi.sendChatMessage.mockResolvedValue({
      trade: {
        _id: 't1', mercado: 'NQ', direccion: 'LONG', estado: 'en_progreso',
        checklist: { dailyBias: 'bullish' },
        chatLog: [{ role: 'user', text: 'estoy alcista' }, { role: 'assistant', text: '¿Key level?' }],
      },
      coachText: '¿Key level?',
    });
    renderTradePage();

    await screen.findByPlaceholderText('Escribe tu respuesta...');
    fireEvent.change(screen.getByPlaceholderText('Escribe tu respuesta...'), { target: { value: 'estoy alcista' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => expect(tradesApi.sendChatMessage).toHaveBeenCalledWith('t1', 'estoy alcista'));
    expect(await screen.findByText('¿Key level?')).toBeInTheDocument();
    const dailyBiasItem = screen.getAllByRole('listitem').find((item) => item.textContent.includes('Daily Bias'));
    expect(dailyBiasItem.textContent).toContain('bullish');
  });

  it('shows the close-trade form when the trade is finished but has no resultado yet', async () => {
    tradesApi.getTrade.mockResolvedValue({
      trade: { _id: 't1', mercado: 'NQ', direccion: 'LONG', estado: 'aprobado', score: 100, checklist: {}, chatLog: [] },
    });
    renderTradePage();

    expect(await screen.findByRole('heading', { name: 'Cerrar trade' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Escribe tu respuesta...')).not.toBeInTheDocument();
  });

  it('closes the trade and shows the resultado/emocion afterward', async () => {
    tradesApi.getTrade.mockResolvedValue({
      trade: { _id: 't1', mercado: 'NQ', direccion: 'LONG', estado: 'aprobado', score: 100, checklist: {}, chatLog: [] },
    });
    tradesApi.closeTrade.mockResolvedValue({
      trade: { _id: 't1', mercado: 'NQ', direccion: 'LONG', estado: 'aprobado', score: 100, checklist: {}, chatLog: [], resultado: '+2R', emocion: 'confiado' },
    });
    renderTradePage();

    await screen.findByRole('heading', { name: 'Cerrar trade' });
    fireEvent.change(screen.getByLabelText(/Resultado/), { target: { value: '+2R' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar trade' }));

    await waitFor(() => expect(tradesApi.closeTrade).toHaveBeenCalledWith('t1', { resultado: '+2R', emocion: 'confiado' }));
    expect(await screen.findByText(/Resultado: \+2R/)).toBeInTheDocument();
  });
});
