const REGLA_ORO_CONFLUENCIAS_MIN = 2;
const REGLA_ORO_MAX_TRADES_DIA = 2;

function computeScore(checklist, tradesHoyDelUsuario) {
  if (checklist.sweepLiquidez === false) {
    return { score: 0, estado: 'rechazado' };
  }

  let score = 100;
  if ((checklist.confluencias ?? 0) < REGLA_ORO_CONFLUENCIAS_MIN) score -= 30;
  if (!checklist.premiumDescuento) score -= 20;
  if (checklist.fomo) score -= 15;
  if (tradesHoyDelUsuario >= REGLA_ORO_MAX_TRADES_DIA) score -= 100;

  score = Math.max(0, score);
  const estado = score > 0 ? 'aprobado' : 'rechazado';

  return { score, estado };
}

module.exports = { computeScore, REGLA_ORO_CONFLUENCIAS_MIN, REGLA_ORO_MAX_TRADES_DIA };
