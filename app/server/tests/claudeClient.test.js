const { getCoachReply, CHECKLIST_QUESTIONS } = require('../src/services/claudeClient');

function mockAiClient({ functionCalls = [], text = '' } = {}) {
  const generateContent = jest.fn().mockResolvedValue({
    response: {
      functionCalls: () => functionCalls,
      text: () => text,
    },
  });
  const getGenerativeModel = jest.fn().mockReturnValue({ generateContent });
  return { getGenerativeModel, generateContent };
}

describe('CHECKLIST_QUESTIONS', () => {
  it('has a question for every field the flow can ask about', () => {
    const fields = ['dailyBias', 'keyLevels', 'pdArray', 'sweepLiquidez', 'secuenciaReversion', 'entradaOTE', 'confluencias', 'premiumDescuento', 'smt', 'fomo'];
    for (const field of fields) {
      expect(typeof CHECKLIST_QUESTIONS[field]).toBe('string');
    }
  });
});

describe('getCoachReply', () => {
  it('returns no tool call and no text when nextField is null (checklist already finished)', async () => {
    const aiClient = mockAiClient();
    const result = await getCoachReply({ aiClient, nextField: null, userMessage: 'hola', planRules: 'reglas' });
    expect(result).toEqual({ toolCall: null, text: null });
    expect(aiClient.getGenerativeModel).not.toHaveBeenCalled();
  });

  it('extracts a function call for the expected field from the Gemini response', async () => {
    const aiClient = mockAiClient({
      functionCalls: [{ name: 'set_checklist_field', args: { value: 'bullish' } }],
      text: '¿Cuál es tu Daily Bias?',
    });

    const result = await getCoachReply({ aiClient, nextField: 'dailyBias', userMessage: 'estoy alcista', planRules: 'reglas' });

    expect(result.toolCall).toEqual({ field: 'dailyBias', value: 'bullish' });
    expect(result.text).toBe('¿Cuál es tu Daily Bias?');
  });

  it('sends a tools array restricted to the current field only', async () => {
    const aiClient = mockAiClient({ text: 'ok' });

    await getCoachReply({ aiClient, nextField: 'pdArray', userMessage: 'FVG', planRules: 'reglas' });

    const config = aiClient.getGenerativeModel.mock.calls[0][0];
    expect(config.tools).toHaveLength(1);
    expect(config.tools[0].functionDeclarations).toHaveLength(1);
    expect(config.tools[0].functionDeclarations[0].name).toBe('set_checklist_field');
    expect(config.model).toBe('gemini-3.6-flash');
  });

  it('returns null toolCall when Gemini replies without calling the function', async () => {
    const aiClient = mockAiClient({ text: 'No entendí, ¿puedes aclarar?' });

    const result = await getCoachReply({ aiClient, nextField: 'dailyBias', userMessage: 'no sé', planRules: 'reglas' });

    expect(result.toolCall).toBeNull();
    expect(result.text).toBe('No entendí, ¿puedes aclarar?');
  });
});
