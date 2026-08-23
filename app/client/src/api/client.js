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
