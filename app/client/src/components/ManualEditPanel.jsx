import { useState } from 'react';
import { CHECKLIST_FIELDS } from './ChecklistPanel';

const BOOLEAN_FIELDS = new Set(['sweepLiquidez', 'entradaOTE', 'premiumDescuento', 'smt', 'fomo']);
const NUMBER_FIELDS = new Set(['confluencias']);
const ENUM_FIELDS = {
  dailyBias: ['bullish', 'bearish'],
  pdArray: ['CISD', 'OB', 'FVG', 'IFVG', 'FIBO OTE', 'WICK CE', 'MMXM'],
};

function parseValueForField(field, rawValue) {
  if (BOOLEAN_FIELDS.has(field)) return rawValue === 'true';
  if (NUMBER_FIELDS.has(field)) return Number(rawValue);
  return rawValue;
}

function fieldLabel(field) {
  const entry = CHECKLIST_FIELDS.find(({ key }) => key === field);
  return entry ? entry.label : field;
}

function ManualEditPanel({ nextField, onSave }) {
  const [open, setOpen] = useState(false);
  const [rawValue, setRawValue] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  if (!nextField) {
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (rawValue === '') {
      setError('Selecciona o escribe un valor antes de guardar.');
      return;
    }
    setSaving(true);
    try {
      await onSave(nextField, parseValueForField(nextField, rawValue));
      setRawValue('');
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-slate-400 text-sm underline">
        Editar campo manualmente ({fieldLabel(nextField)})
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-bg-panel p-3 rounded flex flex-col gap-2 text-sm">
      <div className="flex justify-between items-center">
        <span className="text-slate-300">Campo actual: {fieldLabel(nextField)}</span>
        <button type="button" onClick={() => setOpen(false)} className="text-slate-500">
          cerrar
        </button>
      </div>
      {BOOLEAN_FIELDS.has(nextField) ? (
        <select
          value={rawValue}
          onChange={(e) => setRawValue(e.target.value)}
          className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
        >
          <option value="">Selecciona...</option>
          <option value="true">Sí</option>
          <option value="false">No</option>
        </select>
      ) : ENUM_FIELDS[nextField] ? (
        <select
          value={rawValue}
          onChange={(e) => setRawValue(e.target.value)}
          className="bg-bg border border-slate-700 rounded px-3 py-2 text-slate-100"
        >
          <option value="">Selecciona...</option>
          {ENUM_FIELDS[nextField].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      ) : (
        <input
          value={rawValue}
          onChange={(e) => setRawValue(e.target.value)}
          type={NUMBER_FIELDS.has(nextField) ? 'number' : 'text'}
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
