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
