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
  const [loadError, setLoadError] = useState(null);
  const [createError, setCreateError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [mercado, setMercado] = useState('');
  const [direccion, setDireccion] = useState('LONG');
  const [fecha, setFecha] = useState('');
  const [sesion, setSesion] = useState('NY AM');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    listTrades()
      .then((data) => setTrades(data.trades))
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const { trade } = await createTrade({ mercado, direccion, fecha, sesion });
      navigate(`/trades/${trade._id}`);
    } catch (err) {
      setCreateError(err.message);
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
          {createError && <p className="text-accent-red mb-4">{createError}</p>}
          <button
            type="submit"
            disabled={creating}
            className="bg-accent-green text-bg font-semibold rounded px-3 py-2 disabled:opacity-50"
          >
            {creating ? 'Creando...' : 'Crear'}
          </button>
        </form>
      )}

      {loadError ? (
        <p className="text-accent-red">{loadError}</p>
      ) : loading ? (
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
