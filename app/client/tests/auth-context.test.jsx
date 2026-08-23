import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import ProtectedRoute from '../src/components/ProtectedRoute';
import * as authApi from '../src/api/auth';

vi.mock('../src/api/auth');

function TestConsumer() {
  const { token, user, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="token">{token || 'none'}</span>
      <span data-testid="user">{user ? user.name : 'none'}</span>
      <button onClick={() => login({ email: 'a@b.com', password: 'x' })}>login</button>
      <button onClick={logout}>logout</button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('AuthProvider', () => {
  it('starts with no session when localStorage is empty', () => {
    render(<AuthProvider><TestConsumer /></AuthProvider>);
    expect(screen.getByTestId('token').textContent).toBe('none');
  });

  it('persists the session to localStorage and context after login()', async () => {
    authApi.login.mockResolvedValue({ token: 'tok1', user: { id: '1', name: 'Arthur' } });
    render(<AuthProvider><TestConsumer /></AuthProvider>);

    await act(async () => {
      screen.getByText('login').click();
    });

    expect(screen.getByTestId('token').textContent).toBe('tok1');
    expect(screen.getByTestId('user').textContent).toBe('Arthur');
    expect(localStorage.getItem('token')).toBe('tok1');
    expect(JSON.parse(localStorage.getItem('user'))).toEqual({ id: '1', name: 'Arthur' });
  });

  it('clears the session on logout()', async () => {
    authApi.login.mockResolvedValue({ token: 'tok1', user: { id: '1', name: 'Arthur' } });
    render(<AuthProvider><TestConsumer /></AuthProvider>);
    await act(async () => { screen.getByText('login').click(); });

    await act(async () => { screen.getByText('logout').click(); });

    expect(screen.getByTestId('token').textContent).toBe('none');
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('restores a session already in localStorage on mount', () => {
    localStorage.setItem('token', 'tok2');
    localStorage.setItem('user', JSON.stringify({ id: '2', name: 'Otro' }));

    render(<AuthProvider><TestConsumer /></AuthProvider>);

    expect(screen.getByTestId('token').textContent).toBe('tok2');
    expect(screen.getByTestId('user').textContent).toBe('Otro');
  });
});

describe('ProtectedRoute', () => {
  it('redirects to /login when there is no token', () => {
    render(
      <MemoryRouter initialEntries={['/trades']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/trades" element={<ProtectedRoute><div>Trades Page</div></ProtectedRoute>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('renders children when a token is present', () => {
    localStorage.setItem('token', 'tok1');
    localStorage.setItem('user', JSON.stringify({ id: '1', name: 'A' }));
    render(
      <MemoryRouter initialEntries={['/trades']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/trades" element={<ProtectedRoute><div>Trades Page</div></ProtectedRoute>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Trades Page')).toBeInTheDocument();
  });
});
