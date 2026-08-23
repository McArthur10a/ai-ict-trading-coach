const CHECKLIST_ORDER = [
  'dailyBias',
  'keyLevels',
  'pdArray',
  'sweepLiquidez',
  'secuenciaReversion',
  'entradaOTE',
  'confluencias',
  'premiumDescuento',
  'smt',
  'fomo',
];

const PD_ARRAY_VALUES = ['CISD', 'OB', 'FVG', 'IFVG', 'FIBO OTE', 'WICK CE', 'MMXM'];
const BOOLEAN_FIELDS = new Set(['sweepLiquidez', 'entradaOTE', 'premiumDescuento', 'smt', 'fomo']);

function getNextField(checklist) {
  if (checklist.sweepLiquidez === false) {
    return null; // Regla de Oro #1: sin sweep, no hay entrada -> corta el flujo
  }
  for (const field of CHECKLIST_ORDER) {
    if (checklist[field] === undefined) {
      return field;
    }
  }
  return null;
}

function isValidValue(field, value) {
  if (field === 'dailyBias') return value === 'bullish' || value === 'bearish';
  if (field === 'pdArray') return PD_ARRAY_VALUES.includes(value);
  if (field === 'confluencias') return typeof value === 'number' && Number.isInteger(value) && value >= 0;
  if (BOOLEAN_FIELDS.has(field)) return typeof value === 'boolean';
  if (field === 'keyLevels' || field === 'secuenciaReversion') return typeof value === 'string' && value.trim().length > 0;
  return false;
}

function validateFieldWrite(checklist, field, value) {
  const expected = getNextField(checklist);
  if (field !== expected) {
    throw new Error(`Campo fuera de la pregunta actual: se esperaba "${expected}", llegó "${field}"`);
  }
  if (!isValidValue(field, value)) {
    throw new Error(`Valor inválido para el campo "${field}": ${JSON.stringify(value)}`);
  }
}

module.exports = { CHECKLIST_ORDER, PD_ARRAY_VALUES, getNextField, validateFieldWrite };
