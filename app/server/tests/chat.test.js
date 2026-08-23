const request = require('supertest');
const { createApp } = require('../src/app');
const { startTestDb, stopTestDb, clearTestDb } = require('./setupTestDb');

const app = createApp();

async function registerAndLogin(email = 'arthur@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'secret123', name: 'Arthur' });
  return res.body.token;
}

async function createTrade(token) {
  const res = await request(app)
    .post('/api/trades')
    .set('Authorization', `Bearer ${token}`)
    .send({ mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-14', sesion: 'NY AM' });
  return res.body.trade;
}

function setMockAiResponse({ functionCalls = [], text = '' } = {}) {
  app.locals.aiClient = {
    getGenerativeModel: () => ({
      generateContent: jest.fn().mockResolvedValue({
        response: {
          functionCalls: () => functionCalls,
          text: () => text,
        },
      }),
    }),
  };
}

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

afterEach(async () => {
  await clearTestDb();
});

describe('POST /api/trades/:id/chat', () => {
  it('saves the checklist field when Gemini calls the function, and appends both chat messages', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);
    setMockAiResponse({
      functionCalls: [{ name: 'set_checklist_field', args: { value: 'bullish' } }],
      text: '¿Cuál es tu Daily Bias?',
    });

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'estoy alcista' });

    expect(res.status).toBe(200);
    expect(res.body.trade.checklist.dailyBias).toBe('bullish');
    expect(res.body.coachText).toBe('¿Cuál es tu Daily Bias?');
    expect(res.body.trade.chatLog).toHaveLength(2);
    expect(res.body.trade.chatLog[0]).toMatchObject({ role: 'user', text: 'estoy alcista' });
    expect(res.body.trade.chatLog[1]).toMatchObject({ role: 'assistant', text: '¿Cuál es tu Daily Bias?' });
  });

  it('does not write the checklist when Gemini replies without a function call', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);
    setMockAiResponse({ text: 'No entendí, ¿puedes aclarar?' });

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'no sé' });

    expect(res.status).toBe(200);
    expect(res.body.trade.checklist.dailyBias).toBeUndefined();
    expect(res.body.coachText).toBe('No entendí, ¿puedes aclarar?');
  });

  it('keeps checklist/score intact and returns a graceful message when the Gemini API call fails', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);
    app.locals.aiClient = {
      getGenerativeModel: () => ({
        generateContent: jest.fn().mockRejectedValue(new Error('network down')),
      }),
    };

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'estoy alcista' });

    expect(res.status).toBe(200);
    expect(res.body.trade.checklist.dailyBias).toBeUndefined();
    expect(res.body.coachText).toMatch(/no pudo responder/i);
    expect(res.body.trade.chatLog).toHaveLength(2);
    expect(res.body.trade.chatLog[0]).toMatchObject({ role: 'user', text: 'estoy alcista' });
    expect(res.body.trade.chatLog[1]).toMatchObject({ role: 'assistant', text: res.body.coachText });
  });

  it('computes score and estado once the tool call completes the checklist', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    setMockAiResponse({ functionCalls: [{ name: 'set_checklist_field', args: { value: false } }] });
    // Drive the checklist to the last question (sweepLiquidez=false cuts the flow at step 4)
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'dailyBias', value: 'bullish' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'keyLevels', value: 'NY AM open' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'pdArray', value: 'FVG' });

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'no hubo sweep' });

    expect(res.body.trade.checklist.sweepLiquidez).toBe(false);
    expect(res.body.trade.estado).toBe('rechazado');
    expect(res.body.trade.score).toBe(0);
  });

  it('does not re-score a trade whose checklist flow already finished', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    setMockAiResponse({ functionCalls: [{ name: 'set_checklist_field', args: { value: false } }] });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'dailyBias', value: 'bullish' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'keyLevels', value: 'NY AM open' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'pdArray', value: 'FVG' });

    const closingRes = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'no hubo sweep' });

    expect(closingRes.body.trade.estado).toBe('rechazado');
    expect(closingRes.body.trade.score).toBe(0);

    // Simulate two more trades getting decided today, which would change the
    // "tradesHoyDelUsuario" count used by computeScore if this trade were re-scored.
    await createTrade(token);
    await createTrade(token);

    setMockAiResponse({ text: 'todo bien' });
    const reopenRes = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'una pregunta más' });

    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.trade.estado).toBe('rechazado');
    expect(reopenRes.body.trade.score).toBe(0);
  });

  it('returns 400 when the message is empty or missing', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    const emptyRes = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '' });
    expect(emptyRes.status).toBe(400);

    const missingRes = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(missingRes.status).toBe(400);
  });

  it('returns 404 for a trade owned by another user', async () => {
    const tokenA = await registerAndLogin('a3@example.com');
    const tokenB = await registerAndLogin('b3@example.com');
    const trade = await createTrade(tokenA);
    setMockAiResponse({ text: 'hola' });

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ message: 'hola' });

    expect(res.status).toBe(404);
  });
});
