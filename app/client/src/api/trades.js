import { apiFetch } from './client';

function listTrades() {
  return apiFetch('/api/trades');
}

function createTrade({ mercado, direccion, fecha, sesion }) {
  return apiFetch('/api/trades', {
    method: 'POST',
    body: JSON.stringify({ mercado, direccion, fecha, sesion }),
  });
}

function getTrade(id) {
  return apiFetch(`/api/trades/${id}`);
}

function patchChecklist(id, field, value) {
  return apiFetch(`/api/trades/${id}/checklist`, {
    method: 'PATCH',
    body: JSON.stringify({ field, value }),
  });
}

function sendChatMessage(id, message) {
  return apiFetch(`/api/trades/${id}/chat`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

function closeTrade(id, { resultado, emocion }) {
  return apiFetch(`/api/trades/${id}/close`, {
    method: 'PATCH',
    body: JSON.stringify({ resultado, emocion }),
  });
}

export { listTrades, createTrade, getTrade, patchChecklist, sendChatMessage, closeTrade };
