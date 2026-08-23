const PLAN_RULES_TEXT = `
Reglas de Oro del trader:
1. Sin Sweep = Sin entrada, sin excepciones.
2. Máximo 2 trades/día EN TOTAL, cualquier sesión válida.
3. SHORT en Premium, LONG en Descuento (confirmar con FIBO).
4. Mínimo 2 confluencias (FIB+PDA o PDA+KEY OPEN).
Todas las sesiones (Asia, Londres, NY AM, NY Lunch, NY PM) son igual de válidas.
`.trim();

module.exports = { PLAN_RULES_TEXT };
