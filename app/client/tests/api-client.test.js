import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiFetch, setUnauthorizedHandler } from '../src/api/client';

function mockFetchOnce(status, body) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

beforeEach(() => {
  localStorage.clear();
  setUnauthorizedHandler(null);
});

describe('apiFetch', () => {
  it('adds the Authorization header when a token is stored', async () => {
    localStorage.setItem('token', 'abc123');
    mockFetchOnce(200, { ok: true });

    await apiFetch('/api/trades');

    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer abc123');
  });

  it('does not add an Authorization header when there is no token', async () => {
    mockFetchOnce(200, { ok: true });

    await apiFetch('/api/health');

    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers.Authorization).toBeUndefined();
  });

  it('returns the parsed JSON body on success', async () => {
    mockFetchOnce(200, { trade: { _id: '1' } });

    const result = await apiFetch('/api/trades/1');

    expect(result).toEqual({ trade: { _id: '1' } });
  });

  it('throws with the error message from the body on a non-2xx response', async () => {
    mockFetchOnce(400, { error: 'Campo inválido' });

    await expect(apiFetch('/api/trades/1/checklist', { method: 'PATCH' })).rejects.toThrow('Campo inválido');
  });

  it('calls the unauthorized handler and throws on a 401 response', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockFetchOnce(401, { error: 'Token inválido' });

    await expect(apiFetch('/api/trades')).rejects.toThrow('Token inválido');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('throws a connection error message when fetch itself rejects', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('network down'));

    await expect(apiFetch('/api/trades')).rejects.toThrow('No se pudo conectar con el servidor');
  });
});
