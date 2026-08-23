const { SchemaType } = require('@google/generative-ai');

const CHECKLIST_QUESTIONS = {
  dailyBias: '¿Cuál es tu Daily Bias (HTF): bullish o bearish?',
  keyLevels: '¿Qué Key Level (open, PXH/PXL) estás usando de referencia?',
  pdArray: '¿Qué PD Array soporta tu hipótesis? (CISD, OB, FVG, IFVG, FIBO OTE, WICK CE, MMXM)',
  sweepLiquidez: '¿Hubo sweep de liquidez? Es obligatorio salvo continuación confirmada.',
  secuenciaReversion: 'Describe la secuencia: Rejection → invalidación contraria → CISD → PDA a favor → retest.',
  entradaOTE: '¿La entrada está en el OTE (0.62–0.79 fibo) con OB/FVG dentro?',
  confluencias: '¿Cuántas confluencias tienes? (mínimo 2: FIB+PDA o PDA+KEY OPEN)',
  premiumDescuento: '¿La dirección es coherente con premium/descuento? (SHORT en premium, LONG en descuento)',
  smt: '¿Confirmaste SMT?',
  fomo: '¿Sientes FOMO en esta entrada?',
};

const FIELD_VALUE_SCHEMAS = {
  dailyBias: { type: SchemaType.STRING, enum: ['bullish', 'bearish'] },
  keyLevels: { type: SchemaType.STRING },
  pdArray: { type: SchemaType.STRING, enum: ['CISD', 'OB', 'FVG', 'IFVG', 'FIBO OTE', 'WICK CE', 'MMXM'] },
  sweepLiquidez: { type: SchemaType.BOOLEAN },
  secuenciaReversion: { type: SchemaType.STRING },
  entradaOTE: { type: SchemaType.BOOLEAN },
  confluencias: { type: SchemaType.INTEGER },
  premiumDescuento: { type: SchemaType.BOOLEAN },
  smt: { type: SchemaType.BOOLEAN },
  fomo: { type: SchemaType.BOOLEAN },
};

function fieldFunctionDeclaration(field) {
  return {
    name: 'set_checklist_field',
    description: `Registra la respuesta del trader para el campo "${field}" del checklist ICT. Solo llama esta función si el trader respondió claramente esa pregunta.`,
    parameters: {
      type: SchemaType.OBJECT,
      properties: { value: FIELD_VALUE_SCHEMAS[field] },
      required: ['value'],
    },
  };
}

function buildSystemPrompt(nextField, planRules) {
  return [
    'Eres un coach de trading ICT estricto. Solo puedes preguntar y registrar UN campo del checklist a la vez.',
    `El campo que debes registrar ahora es "${nextField}".`,
    `Pregunta a hacer: ${CHECKLIST_QUESTIONS[nextField]}`,
    'Si el trader responde claramente a esa pregunta, llama la función set_checklist_field con el valor extraído.',
    'Si el trader no responde claramente esa pregunta, no llames la función: pide que aclare en texto.',
    `Reglas del plan del trader:\n${planRules}`,
  ].join('\n');
}

async function getCoachReply({ aiClient, nextField, userMessage, planRules }) {
  if (!nextField) {
    return { toolCall: null, text: null };
  }

  const model = aiClient.getGenerativeModel({
    model: 'gemini-3.6-flash',
    systemInstruction: buildSystemPrompt(nextField, planRules),
    tools: [{ functionDeclarations: [fieldFunctionDeclaration(nextField)] }],
  });

  const result = await model.generateContent(userMessage);
  const response = result.response;

  const functionCalls = typeof response.functionCalls === 'function' ? response.functionCalls() : null;
  const functionCall = functionCalls && functionCalls.length > 0 ? functionCalls[0] : null;
  const text = typeof response.text === 'function' ? response.text() : null;

  return {
    toolCall: functionCall ? { field: nextField, value: functionCall.args.value } : null,
    text: text || null,
  };
}

module.exports = { getCoachReply, CHECKLIST_QUESTIONS };
