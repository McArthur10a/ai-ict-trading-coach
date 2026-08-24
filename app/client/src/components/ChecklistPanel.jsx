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

function getNextField(checklist) {
  if (!checklist || checklist.sweepLiquidez === false) return null;
  for (const { key } of CHECKLIST_FIELDS) {
    if (checklist[key] === undefined) return key;
  }
  return null;
}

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
export { CHECKLIST_FIELDS, getNextField };
