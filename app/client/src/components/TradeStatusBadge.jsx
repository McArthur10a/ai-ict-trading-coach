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
