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
