# AI Trading Coach — Frontend (React) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the React + Vite + Tailwind frontend for the AI Trading Coach: login/register, a journal listing trades, and a trade detail screen with a live checklist, a chat with the coach, a manual "escape hatch" editor, and a close-trade form.

**Architecture:** A single-page app (React Router, client-side routing) with a thin `fetch`-based API client, a React Context for the auth session (JWT + user, persisted to `localStorage`), and three pages (Login/Register, Journal, Trade detail) built from small, independently testable components. No state-management library — the scope doesn't need one.

**Tech Stack:** React 18, Vite, Tailwind CSS, `react-router-dom`, Vitest + React Testing Library.

## Global Constraints

- Frontend lives under `app/client/` in this repo, alongside `app/server/` (the already-built and live-tested backend). CommonJS is NOT used here — this is an ESM Vite project (`"type": "module"` in `package.json`, `import`/`export` throughout).
- Backend API base URL defaults to `http://localhost:4000` (the backend's default `PORT`), overridable via `VITE_API_BASE_URL`. No CORS changes needed — the backend's `cors()` middleware already allows all origins.
- Desktop-only — no responsive/mobile design work in this plan.
- Dark, trading-terminal visual style: dark background (`bg` / `bg-panel` Tailwind colors), green for approved/positive (`accent-green`), red for rejected/negative (`accent-red`), gray for neutral/in-progress (`accent-gray`), monospace font for anything numeric or terminal-like.
- All UI copy is in Spanish, matching the backend's error messages and the existing project's language.
- The checklist field order is fixed and must match the backend's `CHECKLIST_ORDER` exactly: `dailyBias, keyLevels, pdArray, sweepLiquidez, secuenciaReversion, entradaOTE, confluencias, premiumDescuento, smt, fomo` (see `app/server/src/services/checklistFlow.js`).
- Checklist boolean fields are tri-state (`undefined` = not yet asked, `true`/`false` = answered) — a field with value `false` must render as answered (✅), never as unanswered (⬜). Never coerce `undefined` to `false`.
- `localStorage` keys: `token` (JWT string) and `user` (JSON-stringified `{ id, email, name }`).
- Auth session close (resultado + emoción) happens **at any time after** the checklist finishes, from the trade detail page — never forced immediately when the checklist completes, because the real trade result is usually known hours later.
- Spec reference: `docs/superpowers/specs/2026-08-20-ai-trading-coach-frontend-design.md`. Backend reference: `docs/superpowers/specs/2026-08-14-ai-trading-coach-design.md` and `docs/superpowers/plans/2026-08-14-ai-trading-coach-backend.md` (includes the Claude→Gemini provider swap, irrelevant to the frontend but useful for context).

---

## File Structure

```
app/client/
  package.json
  index.html
  vite.config.js
  tailwind.config.js
  postcss.config.js
  src/
    main.jsx
    App.jsx
    index.css
    api/
      client.js                 # apiFetch(path, options) — fetch + JWT header + error parsing
      auth.js                   # register(), login()
      trades.js                 # listTrades, createTrade, getTrade, patchChecklist,
                                 #   sendChatMessage, closeTrade
    context/
      AuthContext.jsx            # AuthProvider + useAuth()
    components/
      ProtectedRoute.jsx
      TradeStatusBadge.jsx
      ChecklistPanel.jsx         # also exports CHECKLIST_FIELDS (shared with ManualEditPanel)
      ChatPanel.jsx
      ManualEditPanel.jsx
      CloseTradeForm.jsx
    pages/
      LoginPage.jsx
      RegisterPage.jsx
      JournalPage.jsx
      TradePage.jsx
  tests/
    setup.js
    smoke.test.jsx
    api-client.test.js
    auth-context.test.jsx
    login-page.test.jsx
    register-page.test.jsx
    journal-page.test.jsx
    checklist-panel.test.jsx
    trade-page.test.jsx
```

---

### Task 1: Scaffold Vite + React + Tailwind + Vitest

**Files:**
- Create: `app/client/package.json`
- Create: `app/client/vite.config.js`
- Create: `app/client/tailwind.config.js`
- Create: `app/client/postcss.config.js`
- Create: `app/client/index.html`
- Create: `app/client/src/main.jsx`
- Create: `app/client/src/App.jsx`
- Create: `app/client/src/index.css`
- Create: `app/client/tests/setup.js`
- Test: `app/client/tests/smoke.test.jsx`

**Interfaces:**
- Produces: a running Vite dev server (`npm run dev`) and a working Vitest setup (`npm test`). `App.jsx` default-exports a component — later tasks replace its contents entirely (this task's version is a placeholder).

- [ ] **Step 1: Create `app/client/package.json`**

```json
{
  "name": "trading-coach-client",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.26.0"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.5.0",
    "@testing-library/react": "^16.0.1",
    "@vitejs/plugin-react": "^4.3.1",
    "autoprefixer": "^10.4.20",
    "jsdom": "^25.0.0",
    "postcss": "^8.4.45",
    "tailwindcss": "^3.4.10",
    "vite": "^5.4.6",
    "vitest": "^2.1.1"
  }
}
```

- [ ] **Step 2: Create `app/client/vite.config.js`**

```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './tests/setup.js',
    globals: true,
  },
});
```

- [ ] **Step 3: Create `app/client/tailwind.config.js`**

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: '#0b0f14',
          panel: '#131a24',
        },
        accent: {
          green: '#22c55e',
          red: '#ef4444',
          gray: '#64748b',
        },
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
```

- [ ] **Step 4: Create `app/client/postcss.config.js`**

```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

- [ ] **Step 5: Create `app/client/index.html`**

```html
<!doctype html>
<html lang="es" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AI Trading Coach</title>
  </head>
  <body class="bg-bg text-slate-100">
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 6: Create `app/client/src/index.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 7: Create `app/client/src/main.jsx`**

```jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 8: Create a placeholder `app/client/src/App.jsx` (no text yet — the test in Step 10 must fail against this)**

```jsx
function App() {
  return <div />;
}

export default App;
```

- [ ] **Step 9: Create `app/client/tests/setup.js`**

```js
import '@testing-library/jest-dom';
```

- [ ] **Step 10: Write the failing smoke test**

Create `app/client/tests/smoke.test.jsx`:

```jsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App';

describe('App smoke test', () => {
  it('renders the app title', () => {
    render(<App />);
    expect(screen.getByText('AI Trading Coach')).toBeInTheDocument();
  });
});
```

- [ ] **Step 11: Install dependencies**

Run: `cd app/client && npm install`
Expected: `node_modules/` created, no errors.

- [ ] **Step 12: Run the test to verify it fails**

Run: `cd app/client && npx vitest run tests/smoke.test.jsx`
Expected: FAIL — "Unable to find an element with the text: AI Trading Coach"

- [ ] **Step 13: Implement the real `app/client/src/App.jsx`**

```jsx
function App() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <h1 className="text-2xl font-mono text-accent-green">AI Trading Coach</h1>
    </div>
  );
}

export default App;
```

- [ ] **Step 14: Run the test to verify it passes**

Run: `cd app/client && npx vitest run tests/smoke.test.jsx`
Expected: PASS

- [ ] **Step 15: Manually verify the dev server and Tailwind styling**

Run: `cd app/client && npm run dev`
Open `http://localhost:5173` in a browser. Expected: a dark page with the green monospace text "AI Trading Coach" centered on screen — confirms Tailwind classes are actually applying, not just present in the JSX. Stop the dev server (Ctrl+C) once confirmed.

- [ ] **Step 16: Commit**

```bash
git add app/client/package.json app/client/package-lock.json app/client/vite.config.js app/client/tailwind.config.js app/client/postcss.config.js app/client/index.html app/client/src/main.jsx app/client/src/App.jsx app/client/src/index.css app/client/tests/setup.js app/client/tests/smoke.test.jsx
git commit -m "feat(client): scaffold Vite + React + Tailwind + Vitest"
```

---

### Task 2: API client core

**Files:**
- Create: `app/client/src/api/client.js`
- Test: `app/client/tests/api-client.test.js`

**Interfaces:**
- Produces: `apiFetch(path, options)` → `Promise<any>` (the parsed JSON body on success, throws `Error` with a Spanish message on failure). `setUnauthorizedHandler(handler)` registers a callback invoked whenever a request gets a `401` response — later tasks wire this to `AuthContext`'s `logout()`.

- [ ] **Step 1: Write the failing tests**

Create `app/client/tests/api-client.test.js`:

```js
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/api-client.test.js`
Expected: FAIL — `Cannot find module '../src/api/client'`

- [ ] **Step 3: Implement `app/client/src/api/client.js`**

```js
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

let unauthorizedHandler = null;

function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function getToken() {
  return localStorage.getItem('token');
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch (err) {
    throw new Error('No se pudo conectar con el servidor');
  }

  const body = await response.json().catch(() => ({}));

  if (response.status === 401) {
    if (unauthorizedHandler) unauthorizedHandler();
    throw new Error(body.error || 'Sesión expirada');
  }

  if (!response.ok) {
    throw new Error(body.error || 'Error inesperado del servidor');
  }

  return body;
}

export { apiFetch, setUnauthorizedHandler };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/api-client.test.js`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add app/client/src/api/client.js app/client/tests/api-client.test.js
git commit -m "feat(client): add API client with JWT header and error handling"
```

---

### Task 3: Auth API + AuthContext + ProtectedRoute

**Files:**
- Create: `app/client/src/api/auth.js`
- Create: `app/client/src/context/AuthContext.jsx`
- Create: `app/client/src/components/ProtectedRoute.jsx`
- Test: `app/client/tests/auth-context.test.jsx`

**Interfaces:**
- Consumes: `apiFetch`, `setUnauthorizedHandler` from Task 2.
- Produces: `AuthProvider` (wraps the app), `useAuth()` → `{ token, user, login(credentials), register(details), logout() }`. `ProtectedRoute` — redirects to `/login` when `token` is falsy, otherwise renders its children.

- [ ] **Step 1: Implement `app/client/src/api/auth.js`**

```js
import { apiFetch } from './client';

function register({ email, password, name }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, name }),
  });
}

function login({ email, password }) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export { register, login };
```

- [ ] **Step 2: Write the failing tests for `AuthContext` and `ProtectedRoute`**

Create `app/client/tests/auth-context.test.jsx`:

```jsx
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
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/auth-context.test.jsx`
Expected: FAIL — `Cannot find module '../src/context/AuthContext'`

- [ ] **Step 4: Implement `app/client/src/context/AuthContext.jsx`**

```jsx
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { login as apiLogin, register as apiRegister } from '../api/auth';
import { setUnauthorizedHandler } from '../api/client';

const AuthContext = createContext(null);

function loadStoredSession() {
  const token = localStorage.getItem('token');
  const rawUser = localStorage.getItem('user');
  if (!token || !rawUser) return { token: null, user: null };
  try {
    return { token, user: JSON.parse(rawUser) };
  } catch {
    return { token: null, user: null };
  }
}

function AuthProvider({ children }) {
  const [session, setSession] = useState(loadStoredSession);

  const persistSession = useCallback((token, user) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setSession({ token, user });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setSession({ token: null, user: null });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(async (credentials) => {
    const { token, user } = await apiLogin(credentials);
    persistSession(token, user);
  }, [persistSession]);

  const register = useCallback(async (details) => {
    const { token, user } = await apiRegister(details);
    persistSession(token, user);
  }, [persistSession]);

  const value = { token: session.token, user: session.user, login, register, logout };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }
  return context;
}

export { AuthProvider, useAuth };
```

- [ ] **Step 5: Implement `app/client/src/components/ProtectedRoute.jsx`**

```jsx
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function ProtectedRoute({ children }) {
  const { token } = useAuth();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default ProtectedRoute;
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/auth-context.test.jsx`
Expected: PASS (6 tests)

- [ ] **Step 7: Commit**

```bash
git add app/client/src/api/auth.js app/client/src/context/AuthContext.jsx app/client/src/components/ProtectedRoute.jsx app/client/tests/auth-context.test.jsx
git commit -m "feat(client): add auth API, AuthContext and ProtectedRoute"
```

---

### Task 4: App shell + Login/Register pages

**Files:**
- Modify: `app/client/src/App.jsx`
- Create: `app/client/src/pages/LoginPage.jsx`
- Create: `app/client/src/pages/RegisterPage.jsx`
- Test: `app/client/tests/login-page.test.jsx`
- Test: `app/client/tests/register-page.test.jsx`

**Interfaces:**
- Consumes: `AuthProvider`, `useAuth` from Task 3.
- Produces: `LoginPage`, `RegisterPage` default exports (no props — read everything from `useAuth()` and route params). `App.jsx` wires `/login` and `/register` and redirects everything else to `/login` (Task 5 will change the redirect target once `/trades` exists).

- [ ] **Step 1: Write the failing tests for `LoginPage`**

Create `app/client/tests/login-page.test.jsx`:

```jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../src/pages/LoginPage';
import { useAuth } from '../src/context/AuthContext';

vi.mock('../src/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('LoginPage', () => {
  it('calls login with the entered credentials on submit', async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    useAuth.mockReturnValue({ login });

    render(<MemoryRouter><LoginPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar/i }));

    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: 'a@b.com', password: 'secret123' }));
  });

  it('shows an error message when login fails', async () => {
    const login = vi.fn().mockRejectedValue(new Error('Credenciales inválidas'));
    useAuth.mockReturnValue({ login });

    render(<MemoryRouter><LoginPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: /entrar/i }));

    expect(await screen.findByText('Credenciales inválidas')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/login-page.test.jsx`
Expected: FAIL — `Cannot find module '../src/pages/LoginPage'`

- [ ] **Step 3: Implement `app/client/src/pages/LoginPage.jsx`**

```jsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate('/trades');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={handleSubmit} className="bg-bg-panel p-8 rounded-lg w-80 flex flex-col gap-4">
        <h1 className="text-xl font-mono text-accent-green mb-2">AI Trading Coach</h1>
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
          />
        </label>
        {error && <p className="text-accent-red text-sm">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
        >
          {submitting ? 'Entrando...' : 'Entrar'}
        </button>
        <p className="text-sm text-slate-400">
          ¿No tienes cuenta? <Link to="/register" className="text-accent-green">Regístrate</Link>
        </p>
      </form>
    </div>
  );
}

export default LoginPage;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/login-page.test.jsx`
Expected: PASS (2 tests)

- [ ] **Step 5: Write the failing tests for `RegisterPage`**

Create `app/client/tests/register-page.test.jsx`:

```jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RegisterPage from '../src/pages/RegisterPage';
import { useAuth } from '../src/context/AuthContext';

vi.mock('../src/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RegisterPage', () => {
  it('calls register with the entered details on submit', async () => {
    const register = vi.fn().mockResolvedValue(undefined);
    useAuth.mockReturnValue({ register });

    render(<MemoryRouter><RegisterPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Arthur' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    await waitFor(() => expect(register).toHaveBeenCalledWith({ name: 'Arthur', email: 'a@b.com', password: 'secret123' }));
  });

  it('shows an error message when registration fails', async () => {
    const register = vi.fn().mockRejectedValue(new Error('Ese email ya está registrado'));
    useAuth.mockReturnValue({ register });

    render(<MemoryRouter><RegisterPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Arthur' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /crear cuenta/i }));

    expect(await screen.findByText('Ese email ya está registrado')).toBeInTheDocument();
  });
});
```

- [ ] **Step 6: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/register-page.test.jsx`
Expected: FAIL — `Cannot find module '../src/pages/RegisterPage'`

- [ ] **Step 7: Implement `app/client/src/pages/RegisterPage.jsx`**

```jsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({ name, email, password });
      navigate('/trades');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={handleSubmit} className="bg-bg-panel p-8 rounded-lg w-80 flex flex-col gap-4">
        <h1 className="text-xl font-mono text-accent-green mb-2">Crear cuenta</h1>
        <label className="flex flex-col gap-1 text-sm">
          Nombre
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
          />
        </label>
        {error && <p className="text-accent-red text-sm">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
        >
          {submitting ? 'Creando...' : 'Crear cuenta'}
        </button>
        <p className="text-sm text-slate-400">
          ¿Ya tienes cuenta? <Link to="/login" className="text-accent-green">Inicia sesión</Link>
        </p>
      </form>
    </div>
  );
}

export default RegisterPage;
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/register-page.test.jsx`
Expected: PASS (2 tests)

- [ ] **Step 9: Implement `app/client/src/App.jsx`**

```jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
```

- [ ] **Step 10: Manually verify in the browser**

Run: `cd app/client && npm run dev` (in one terminal) and make sure the backend is running too (`cd app/server && npm run dev` in another, with a valid `.env`). Open `http://localhost:5173` — should redirect to `/login`. Try registering a new user and logging in — should redirect to `/trades` (a blank/404-ish page is fine for now, `JournalPage` doesn't exist until Task 5). Stop both dev servers once confirmed.

- [ ] **Step 11: Run the full test suite**

Run: `cd app/client && npx vitest run`
Expected: PASS — all tests across all files so far.

- [ ] **Step 12: Commit**

```bash
git add app/client/src/App.jsx app/client/src/pages/LoginPage.jsx app/client/src/pages/RegisterPage.jsx app/client/tests/login-page.test.jsx app/client/tests/register-page.test.jsx
git commit -m "feat(client): add App routing shell, LoginPage and RegisterPage"
```

---

### Task 5: Trades API + TradeStatusBadge + JournalPage

**Files:**
- Create: `app/client/src/api/trades.js`
- Create: `app/client/src/components/TradeStatusBadge.jsx`
- Create: `app/client/src/pages/JournalPage.jsx`
- Modify: `app/client/src/App.jsx`
- Test: `app/client/tests/journal-page.test.jsx`

**Interfaces:**
- Consumes: `apiFetch` from Task 2, `useAuth` from Task 3, `ProtectedRoute` from Task 3.
- Produces: `listTrades()`, `createTrade({mercado,direccion,fecha,sesion})`, `getTrade(id)`, `patchChecklist(id,field,value)`, `sendChatMessage(id,message)`, `closeTrade(id,{resultado,emocion})` — all return the parsed API response (e.g. `{ trade }` or `{ trades }`). `TradeStatusBadge({ estado })` — presentational only. `JournalPage` — no props, reads everything itself.

- [ ] **Step 1: Implement `app/client/src/api/trades.js`** (no dedicated unit tests — thin wrappers over `apiFetch`, already covered; exercised indirectly by `JournalPage`'s and later `TradePage`'s tests via mocking)

```js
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
```

- [ ] **Step 2: Implement `app/client/src/components/TradeStatusBadge.jsx`**

```jsx
const STYLES = {
  aprobado: 'bg-accent-green/20 text-accent-green',
  rechazado: 'bg-accent-red/20 text-accent-red',
  en_progreso: 'bg-accent-gray/20 text-accent-gray',
};

const LABELS = {
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  en_progreso: 'En progreso',
};

function TradeStatusBadge({ estado }) {
  const style = STYLES[estado] || STYLES.en_progreso;
  const label = LABELS[estado] || estado;
  return (
    <span className={`px-2 py-1 rounded text-xs font-mono ${style}`}>
      {label}
    </span>
  );
}

export default TradeStatusBadge;
```

- [ ] **Step 3: Write the failing tests for `JournalPage`**

Create `app/client/tests/journal-page.test.jsx`:

```jsx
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
});
```

- [ ] **Step 4: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/journal-page.test.jsx`
Expected: FAIL — `Cannot find module '../src/pages/JournalPage'`

- [ ] **Step 5: Implement `app/client/src/pages/JournalPage.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listTrades, createTrade } from '../api/trades';
import TradeStatusBadge from '../components/TradeStatusBadge';
import { useAuth } from '../context/AuthContext';

const SESIONES = ['Asia', 'Londres', 'NY AM', 'NY Lunch', 'NY PM'];

function JournalPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [mercado, setMercado] = useState('');
  const [direccion, setDireccion] = useState('LONG');
  const [fecha, setFecha] = useState('');
  const [sesion, setSesion] = useState(SESIONES[0]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    listTrades()
      .then((data) => setTrades(data.trades))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const { trade } = await createTrade({ mercado, direccion, fecha, sesion });
      navigate(`/trades/${trade._id}`);
    } catch (err) {
      setError(err.message);
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-mono text-accent-green">Journal</h1>
        <div className="flex gap-3">
          <button
            onClick={() => setShowForm((v) => !v)}
            className="bg-accent-green text-bg font-semibold rounded px-3 py-2"
          >
            + Nuevo trade
          </button>
          <button onClick={logout} className="text-slate-400 text-sm">
            Salir
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-bg-panel p-4 rounded-lg mb-6 flex gap-3 items-end flex-wrap">
          <label className="flex flex-col gap-1 text-sm">
            Mercado
            <input
              value={mercado}
              onChange={(e) => setMercado(e.target.value)}
              required
              className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Dirección
            <select
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
            >
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Fecha
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              required
              className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Sesión
            <select
              value={sesion}
              onChange={(e) => setSesion(e.target.value)}
              className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
            >
              {SESIONES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={creating}
            className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
          >
            {creating ? 'Creando...' : 'Crear'}
          </button>
        </form>
      )}

      {error && <p className="text-accent-red mb-4">{error}</p>}
      {loading ? (
        <p className="text-slate-400">Cargando...</p>
      ) : trades.length === 0 ? (
        <p className="text-slate-400">Todavía no tienes trades registrados.</p>
      ) : (
        <table className="w-full text-left font-mono text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700">
              <th className="py-2">Mercado</th>
              <th>Fecha</th>
              <th>Sesión</th>
              <th>Estado</th>
              <th>Score</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr key={trade._id} className="border-b border-slate-800 hover:bg-bg-panel">
                <td className="py-2">
                  <Link to={`/trades/${trade._id}`} className="text-accent-green">
                    {trade.mercado} {trade.direccion}
                  </Link>
                </td>
                <td>{trade.fecha}</td>
                <td>{trade.sesion}</td>
                <td><TradeStatusBadge estado={trade.estado} /></td>
                <td>{trade.score ?? '—'}</td>
                <td>{trade.resultado ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default JournalPage;
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/journal-page.test.jsx`
Expected: PASS (3 tests)

- [ ] **Step 7: Modify `app/client/src/App.jsx`** to add the protected `/trades` route and redirect there instead of `/login`

```jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import JournalPage from './pages/JournalPage';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/trades" element={<ProtectedRoute><JournalPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/trades" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
```

- [ ] **Step 8: Manually verify in the browser**

With both dev servers running (backend + `npm run dev` in `app/client`), log in and confirm the Journal page loads, shows the empty state, and that "+ Nuevo trade" creates a trade and navigates to `/trades/<id>` (a blank page is expected there until Task 7).

- [ ] **Step 9: Run the full test suite**

Run: `cd app/client && npx vitest run`
Expected: PASS — all tests across all files so far.

- [ ] **Step 10: Commit**

```bash
git add app/client/src/api/trades.js app/client/src/components/TradeStatusBadge.jsx app/client/src/pages/JournalPage.jsx app/client/src/App.jsx app/client/tests/journal-page.test.jsx
git commit -m "feat(client): add trades API, TradeStatusBadge and JournalPage"
```

---

### Task 6: ChecklistPanel component

**Files:**
- Create: `app/client/src/components/ChecklistPanel.jsx`
- Test: `app/client/tests/checklist-panel.test.jsx`

**Interfaces:**
- Produces: `ChecklistPanel({ checklist })` — pure presentational component, no API calls. Also exports `CHECKLIST_FIELDS` (array of `{ key, label }` in the fixed backend order) — Task 7's `ManualEditPanel` imports this.

- [ ] **Step 1: Write the failing tests**

Create `app/client/tests/checklist-panel.test.jsx`:

```jsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ChecklistPanel from '../src/components/ChecklistPanel';

describe('ChecklistPanel', () => {
  it('renders all 10 fields as unanswered (⬜) when checklist is empty', () => {
    render(<ChecklistPanel checklist={{}} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(10);
    items.forEach((item) => {
      expect(item.textContent.startsWith('⬜')).toBe(true);
    });
  });

  it('shows a field as answered (✅) with its value when set', () => {
    render(<ChecklistPanel checklist={{ dailyBias: 'bullish', confluencias: 3 }} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0].textContent).toContain('✅');
    expect(items[0].textContent).toContain('Daily Bias');
    expect(items[0].textContent).toContain('bullish');
  });

  it('treats sweepLiquidez=false as answered, not unanswered', () => {
    render(<ChecklistPanel checklist={{ sweepLiquidez: false }} />);
    const items = screen.getAllByRole('listitem');
    const sweepItem = items.find((item) => item.textContent.includes('Sweep de Liquidez'));
    expect(sweepItem.textContent.startsWith('✅')).toBe(true);
    expect(sweepItem.textContent).toContain('No');
  });

  it('renders fields in the same order as the backend checklist flow', () => {
    render(<ChecklistPanel checklist={{}} />);
    const items = screen.getAllByRole('listitem');
    const labels = items.map((item) => item.textContent.replace(/^[⬜✅]\s*/, ''));
    expect(labels[0]).toBe('Daily Bias');
    expect(labels[labels.length - 1]).toBe('FOMO');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/checklist-panel.test.jsx`
Expected: FAIL — `Cannot find module '../src/components/ChecklistPanel'`

- [ ] **Step 3: Implement `app/client/src/components/ChecklistPanel.jsx`**

```jsx
const CHECKLIST_FIELDS = [
  { key: 'dailyBias', label: 'Daily Bias' },
  { key: 'keyLevels', label: 'Key Levels' },
  { key: 'pdArray', label: 'PD Array' },
  { key: 'sweepLiquidez', label: 'Sweep de Liquidez' },
  { key: 'secuenciaReversion', label: 'Secuencia de Reversión' },
  { key: 'entradaOTE', label: 'Entrada OTE' },
  { key: 'confluencias', label: 'Confluencias' },
  { key: 'premiumDescuento', label: 'Premium/Descuento' },
  { key: 'smt', label: 'SMT' },
  { key: 'fomo', label: 'FOMO' },
];

function formatValue(value) {
  if (value === true) return 'Sí';
  if (value === false) return 'No';
  return String(value);
}

function ChecklistPanel({ checklist }) {
  return (
    <ul className="flex flex-col gap-2 font-mono text-sm">
      {CHECKLIST_FIELDS.map(({ key, label }) => {
        const value = checklist ? checklist[key] : undefined;
        const answered = value !== undefined;
        return (
          <li key={key} className="flex justify-between border-b border-slate-800 pb-1">
            <span>{answered ? '✅' : '⬜'} {label}</span>
            {answered && <span className="text-slate-400">{formatValue(value)}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default ChecklistPanel;
export { CHECKLIST_FIELDS };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/checklist-panel.test.jsx`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add app/client/src/components/ChecklistPanel.jsx app/client/tests/checklist-panel.test.jsx
git commit -m "feat(client): add ChecklistPanel component"
```

---

### Task 7: ChatPanel, ManualEditPanel, CloseTradeForm and TradePage assembly

**Files:**
- Create: `app/client/src/components/ChatPanel.jsx`
- Create: `app/client/src/components/ManualEditPanel.jsx`
- Create: `app/client/src/components/CloseTradeForm.jsx`
- Create: `app/client/src/pages/TradePage.jsx`
- Modify: `app/client/src/App.jsx`
- Test: `app/client/tests/trade-page.test.jsx`

**Interfaces:**
- Consumes: `getTrade`, `patchChecklist`, `sendChatMessage`, `closeTrade` from Task 5's `api/trades.js`; `ChecklistPanel` and `CHECKLIST_FIELDS` from Task 6; `TradeStatusBadge` from Task 5.
- Produces: `ChatPanel({ chatLog, onSend, disabled })`, `ManualEditPanel({ onSave })`, `CloseTradeForm({ onClose })` — all presentational/interactive components taking callback props, no direct API calls themselves (the page owns data fetching). `TradePage` — reads `id` from the route params.

- [ ] **Step 1: Implement `app/client/src/components/ChatPanel.jsx`**

```jsx
import { useState } from 'react';

function ChatPanel({ chatLog, onSend, disabled }) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await onSend(message);
      setMessage('');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto flex flex-col gap-2 mb-4">
        {chatLog.map((entry, index) => (
          <div
            key={index}
            className={`max-w-[80%] px-3 py-2 rounded font-mono text-sm ${
              entry.role === 'user'
                ? 'self-end bg-accent-green/20 text-accent-green'
                : 'self-start bg-bg-panel text-slate-200'
            }`}
          >
            {entry.text}
          </div>
        ))}
      </div>
      {!disabled && (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Escribe tu respuesta..."
            className="flex-1 bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
          />
          <button
            type="submit"
            disabled={sending}
            className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
          >
            Enviar
          </button>
        </form>
      )}
    </div>
  );
}

export default ChatPanel;
```

- [ ] **Step 2: Implement `app/client/src/components/ManualEditPanel.jsx`**

```jsx
import { useState } from 'react';
import { CHECKLIST_FIELDS } from './ChecklistPanel';

const BOOLEAN_FIELDS = new Set(['sweepLiquidez', 'entradaOTE', 'premiumDescuento', 'smt', 'fomo']);
const NUMBER_FIELDS = new Set(['confluencias']);

function parseValueForField(field, rawValue) {
  if (BOOLEAN_FIELDS.has(field)) return rawValue === 'true';
  if (NUMBER_FIELDS.has(field)) return Number(rawValue);
  return rawValue;
}

function ManualEditPanel({ onSave }) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState(CHECKLIST_FIELDS[0].key);
  const [rawValue, setRawValue] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave(field, parseValueForField(field, rawValue));
      setRawValue('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-slate-400 text-sm underline">
        Editar campo manualmente
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-bg-panel p-3 rounded flex flex-col gap-2 text-sm">
      <div className="flex justify-between items-center">
        <span className="text-slate-300">Editar campo manualmente</span>
        <button type="button" onClick={() => setOpen(false)} className="text-slate-500">
          cerrar
        </button>
      </div>
      <select
        value={field}
        onChange={(e) => setField(e.target.value)}
        className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
      >
        {CHECKLIST_FIELDS.map(({ key, label }) => (
          <option key={key} value={key}>{label}</option>
        ))}
      </select>
      {BOOLEAN_FIELDS.has(field) ? (
        <select
          value={rawValue}
          onChange={(e) => setRawValue(e.target.value)}
          className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
        >
          <option value="">Selecciona...</option>
          <option value="true">Sí</option>
          <option value="false">No</option>
        </select>
      ) : (
        <input
          value={rawValue}
          onChange={(e) => setRawValue(e.target.value)}
          type={NUMBER_FIELDS.has(field) ? 'number' : 'text'}
          className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
        />
      )}
      {error && <p className="text-accent-red">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
      >
        {saving ? 'Guardando...' : 'Guardar'}
      </button>
    </form>
  );
}

export default ManualEditPanel;
```

- [ ] **Step 3: Implement `app/client/src/components/CloseTradeForm.jsx`**

```jsx
import { useState } from 'react';

const EMOCIONES = ['confiado', 'temeroso', 'ansioso', 'impulsivo'];

function CloseTradeForm({ onClose }) {
  const [resultado, setResultado] = useState('');
  const [emocion, setEmocion] = useState(EMOCIONES[0]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onClose({ resultado, emocion });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-bg-panel p-4 rounded-lg flex flex-col gap-3">
      <h2 className="font-mono text-accent-green">Cerrar trade</h2>
      <label className="flex flex-col gap-1 text-sm">
        Resultado (ej. +2R, -1R)
        <input
          value={resultado}
          onChange={(e) => setResultado(e.target.value)}
          required
          className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Emoción
        <select
          value={emocion}
          onChange={(e) => setEmocion(e.target.value)}
          className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
        >
          {EMOCIONES.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
      </label>
      {error && <p className="text-accent-red text-sm">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
      >
        {saving ? 'Guardando...' : 'Cerrar trade'}
      </button>
    </form>
  );
}

export default CloseTradeForm;
```

- [ ] **Step 4: Write the failing tests for `TradePage`**

Create `app/client/tests/trade-page.test.jsx`:

```jsx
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
```

- [ ] **Step 5: Run tests to verify they fail**

Run: `cd app/client && npx vitest run tests/trade-page.test.jsx`
Expected: FAIL — `Cannot find module '../src/pages/TradePage'`

- [ ] **Step 6: Implement `app/client/src/pages/TradePage.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getTrade, patchChecklist, sendChatMessage, closeTrade } from '../api/trades';
import ChecklistPanel from '../components/ChecklistPanel';
import ChatPanel from '../components/ChatPanel';
import ManualEditPanel from '../components/ManualEditPanel';
import CloseTradeForm from '../components/CloseTradeForm';
import TradeStatusBadge from '../components/TradeStatusBadge';

function TradePage() {
  const { id } = useParams();
  const [trade, setTrade] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTrade(id)
      .then((data) => setTrade(data.trade))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleSend(message) {
    const { trade: updated } = await sendChatMessage(id, message);
    setTrade(updated);
  }

  async function handleManualSave(field, value) {
    const { trade: updated } = await patchChecklist(id, field, value);
    setTrade(updated);
  }

  async function handleClose({ resultado, emocion }) {
    const { trade: updated } = await closeTrade(id, { resultado, emocion });
    setTrade(updated);
  }

  if (loading) return <p className="p-8 text-slate-400">Cargando...</p>;
  if (error) return <p className="p-8 text-accent-red">{error}</p>;
  if (!trade) return null;

  const inProgress = trade.estado === 'en_progreso';
  const needsClose = !inProgress && (trade.resultado === undefined || trade.resultado === null);

  return (
    <div className="min-h-screen p-8">
      <Link to="/trades" className="text-slate-400 text-sm mb-4 inline-block">← Volver al journal</Link>
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-2xl font-mono text-accent-green">
          {trade.mercado} {trade.direccion}
        </h1>
        <TradeStatusBadge estado={trade.estado} />
        {trade.score !== undefined && trade.score !== null && (
          <span className="font-mono text-slate-300">Score: {trade.score}</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <ChecklistPanel checklist={trade.checklist} />
          {inProgress && <div className="mt-4"><ManualEditPanel onSave={handleManualSave} /></div>}
        </div>
        <div>
          {needsClose ? (
            <CloseTradeForm onClose={handleClose} />
          ) : !inProgress ? (
            <p className="font-mono text-slate-300">
              Resultado: {trade.resultado} — Emoción: {trade.emocion}
            </p>
          ) : null}
          <div className="h-96 mt-4">
            <ChatPanel chatLog={trade.chatLog} onSend={handleSend} disabled={!inProgress} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default TradePage;
```

- [ ] **Step 7: Run tests to verify they pass**

Run: `cd app/client && npx vitest run tests/trade-page.test.jsx`
Expected: PASS (4 tests)

- [ ] **Step 8: Modify `app/client/src/App.jsx`** to add the `/trades/:id` route

```jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import JournalPage from './pages/JournalPage';
import TradePage from './pages/TradePage';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/trades" element={<ProtectedRoute><JournalPage /></ProtectedRoute>} />
          <Route path="/trades/:id" element={<ProtectedRoute><TradePage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/trades" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
```

- [ ] **Step 9: Run the full test suite**

Run: `cd app/client && npx vitest run`
Expected: PASS — all tests across every file in the project.

- [ ] **Step 10: Manually verify the full flow in the browser**

With both dev servers running (backend with a valid `.env` including `GEMINI_API_KEY`, and `cd app/client && npm run dev`):
1. Register a new user, get redirected to `/trades`.
2. Create a new trade via "+ Nuevo trade" — confirm it navigates to the trade's detail page.
3. Chat with the coach until the checklist completes — confirm the `ChecklistPanel` updates live with ✅ marks and values as Gemini extracts them, and the score/estado appear once done.
4. Try "Editar campo manualmente" to confirm the escape hatch works.
5. Once the trade is aprobado/rechazado, confirm the `CloseTradeForm` appears in place of the chat input, and that submitting it shows the resultado/emoción as text.
6. Go back to `/trades` and confirm the journal table shows the updated trade with its score/estado/resultado.

- [ ] **Step 11: Commit**

```bash
git add app/client/src/components/ChatPanel.jsx app/client/src/components/ManualEditPanel.jsx app/client/src/components/CloseTradeForm.jsx app/client/src/pages/TradePage.jsx app/client/src/App.jsx app/client/tests/trade-page.test.jsx
git commit -m "feat(client): add ChatPanel, ManualEditPanel, CloseTradeForm and TradePage"
```

---

## Manual verification (after Task 7)

Once all tasks are done and all automated tests pass, do one more full pass in a real browser
(covered in Task 7 Step 10) with the backend pointed at the real MongoDB Atlas cluster and Gemini
key already configured in `app/server/.env` — this is the same infrastructure already validated
live during the backend's manual testing session.
