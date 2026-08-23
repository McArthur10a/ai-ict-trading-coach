const { computeScore } = require('../src/services/scoreEngine');

const fullChecklist = {
  dailyBias: 'bullish',
  keyLevels: 'NY AM open',
  pdArray: 'FVG',
  sweepLiquidez: true,
  secuenciaReversion: 'rejection -> CISD -> retest',
  entradaOTE: true,
  confluencias: 2,
  premiumDescuento: true,
  smt: true,
  fomo: false,
};

describe('computeScore', () => {
  it('rejects the trade outright when sweepLiquidez is false (Regla de Oro #1)', () => {
    const result = computeScore({ ...fullChecklist, sweepLiquidez: false }, 0);
    expect(result).toEqual({ score: 0, estado: 'rechazado' });
  });

  it('approves a fully compliant checklist with a perfect score', () => {
    const result = computeScore(fullChecklist, 0);
    expect(result).toEqual({ score: 100, estado: 'aprobado' });
  });

  it('penalizes fewer than 2 confluencias (Regla de Oro #4)', () => {
    const result = computeScore({ ...fullChecklist, confluencias: 1 }, 0);
    expect(result.score).toBe(70);
  });

  it('penalizes missing premium/descuento coherence (Regla de Oro #3)', () => {
    const result = computeScore({ ...fullChecklist, premiumDescuento: false }, 0);
    expect(result.score).toBe(80);
  });

  it('penalizes FOMO', () => {
    const result = computeScore({ ...fullChecklist, fomo: true }, 0);
    expect(result.score).toBe(85);
  });

  it('zeroes out the score when the user already traded twice today (Regla de Oro #2)', () => {
    const result = computeScore(fullChecklist, 2);
    expect(result).toEqual({ score: 0, estado: 'rechazado' });
  });

  it('never returns a negative score', () => {
    const result = computeScore({ ...fullChecklist, confluencias: 0, premiumDescuento: false, fomo: true }, 2);
    expect(result.score).toBe(0);
  });
});
