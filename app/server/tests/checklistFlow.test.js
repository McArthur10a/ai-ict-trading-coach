const { CHECKLIST_ORDER, getNextField, validateFieldWrite } = require('../src/services/checklistFlow');

describe('CHECKLIST_ORDER', () => {
  it('has 10 fields starting with dailyBias and ending with fomo', () => {
    expect(CHECKLIST_ORDER).toHaveLength(10);
    expect(CHECKLIST_ORDER[0]).toBe('dailyBias');
    expect(CHECKLIST_ORDER[CHECKLIST_ORDER.length - 1]).toBe('fomo');
  });
});

describe('getNextField', () => {
  it('returns the first field for an empty checklist', () => {
    expect(getNextField({})).toBe('dailyBias');
  });

  it('returns the next unset field in order', () => {
    expect(getNextField({ dailyBias: 'bullish', keyLevels: 'NY AM open' })).toBe('pdArray');
  });

  it('returns null when sweepLiquidez is explicitly false (Regla de Oro #1 cuts the flow)', () => {
    const checklist = { dailyBias: 'bullish', keyLevels: 'x', pdArray: 'FVG', sweepLiquidez: false };
    expect(getNextField(checklist)).toBeNull();
  });

  it('does not treat sweepLiquidez=false the same as unset', () => {
    // unset (undefined) means "still need to ask it" -> returns sweepLiquidez
    const partial = { dailyBias: 'bullish', keyLevels: 'x', pdArray: 'FVG' };
    expect(getNextField(partial)).toBe('sweepLiquidez');
  });

  it('returns null once every field is set', () => {
    const complete = {
      dailyBias: 'bullish',
      keyLevels: 'x',
      pdArray: 'FVG',
      sweepLiquidez: true,
      secuenciaReversion: 'x',
      entradaOTE: true,
      confluencias: 2,
      premiumDescuento: true,
      smt: true,
      fomo: false,
    };
    expect(getNextField(complete)).toBeNull();
  });
});

describe('validateFieldWrite', () => {
  it('throws if the field is not the currently expected one', () => {
    expect(() => validateFieldWrite({}, 'pdArray', 'FVG')).toThrow(/campo fuera de la pregunta actual/i);
  });

  it('accepts a write to the currently expected field with a valid value', () => {
    expect(() => validateFieldWrite({}, 'dailyBias', 'bullish')).not.toThrow();
  });

  it('rejects an invalid value for dailyBias', () => {
    expect(() => validateFieldWrite({}, 'dailyBias', 'sideways')).toThrow(/valor inválido/i);
  });

  it('rejects an invalid value for pdArray', () => {
    const checklist = { dailyBias: 'bullish', keyLevels: 'x' };
    expect(() => validateFieldWrite(checklist, 'pdArray', 'RANDOM')).toThrow(/valor inválido/i);
  });

  it('rejects a non-boolean value for a boolean field', () => {
    const checklist = { dailyBias: 'bullish', keyLevels: 'x', pdArray: 'FVG' };
    expect(() => validateFieldWrite(checklist, 'sweepLiquidez', 'yes')).toThrow(/valor inválido/i);
  });

  it('rejects a negative number for confluencias', () => {
    const checklist = {
      dailyBias: 'bullish',
      keyLevels: 'x',
      pdArray: 'FVG',
      sweepLiquidez: true,
      secuenciaReversion: 'x',
      entradaOTE: true,
    };
    expect(() => validateFieldWrite(checklist, 'confluencias', -1)).toThrow(/valor inválido/i);
  });
});
