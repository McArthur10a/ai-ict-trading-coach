const request = require('supertest');
const { createApp } = require('../src/app');
const { startTestDb, stopTestDb, clearTestDb } = require('./setupTestDb');
const { computeScore } = require('../src/services/scoreEngine');

const app = createApp();

async function registerAndLogin(email = 'arthur@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'secret123', name: 'Arthur' });
  return res.body.token;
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

describe('POST /api/trades', () => {
  it('creates a trade for the authenticated user', async () => {
    const token = await registerAndLogin();

    const res = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${token}`)
      .send({ mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-14', sesion: 'NY AM' });

    expect(res.status).toBe(201);
    expect(res.body.trade.mercado).toBe('NQ');
    expect(res.body.trade.estado).toBe('en_progreso');
    expect(res.body.trade.checklist).toEqual({});
  });

  it('returns 400 when a required field is missing (Mongoose ValidationError)', async () => {
    const token = await registerAndLogin();

    const res = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${token}`)
      .send({ mercado: 'NQ', fecha: '2026-08-14', sesion: 'NY AM' });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/trades', () => {
  it('only returns trades belonging to the authenticated user', async () => {
    const tokenA = await registerAndLogin('a@example.com');
    const tokenB = await registerAndLogin('b@example.com');

    await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-14', sesion: 'NY AM' });

    const res = await request(app).get('/api/trades').set('Authorization', `Bearer ${tokenB}`);

    expect(res.status).toBe(200);
    expect(res.body.trades).toEqual([]);
  });
});

describe('GET /api/trades/:id', () => {
  it('returns 404 for a trade owned by another user', async () => {
    const tokenA = await registerAndLogin('a@example.com');
    const tokenB = await registerAndLogin('b@example.com');

    const created = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-14', sesion: 'NY AM' });

    const res = await request(app)
      .get(`/api/trades/${created.body.trade._id}`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(res.status).toBe(404);
  });

  it('returns 404 (not 500) for a malformed id (Mongoose CastError)', async () => {
    const token = await registerAndLogin();

    const res = await request(app)
      .get('/api/trades/not-an-id')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/trades/:id/checklist', () => {
  async function createTrade(token) {
    const res = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${token}`)
      .send({ mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-14', sesion: 'NY AM' });
    return res.body.trade;
  }

  it('writes the currently expected field and returns the updated trade', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    const res = await request(app)
      .patch(`/api/trades/${trade._id}/checklist`)
      .set('Authorization', `Bearer ${token}`)
      .send({ field: 'dailyBias', value: 'bullish' });

    expect(res.status).toBe(200);
    expect(res.body.trade.checklist.dailyBias).toBe('bullish');
    expect(res.body.trade.estado).toBe('en_progreso');
  });

  it('rejects a write to a field that is not the currently expected one', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    const res = await request(app)
      .patch(`/api/trades/${trade._id}/checklist`)
      .set('Authorization', `Bearer ${token}`)
      .send({ field: 'pdArray', value: 'FVG' });

    expect(res.status).toBe(400);
  });

  it('marks the trade rechazado immediately when sweepLiquidez is false', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'dailyBias', value: 'bullish' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'keyLevels', value: 'NY AM open' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'pdArray', value: 'FVG' });
    const res = await request(app)
      .patch(`/api/trades/${trade._id}/checklist`)
      .set('Authorization', `Bearer ${token}`)
      .send({ field: 'sweepLiquidez', value: false });

    expect(res.status).toBe(200);
    expect(res.body.trade.estado).toBe('rechazado');
    expect(res.body.trade.score).toBe(0);
  });

  it('returns 404 for a trade owned by another user', async () => {
    const tokenA = await registerAndLogin('a2@example.com');
    const tokenB = await registerAndLogin('b2@example.com');
    const trade = await createTrade(tokenA);

    const res = await request(app)
      .patch(`/api/trades/${trade._id}/checklist`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ field: 'dailyBias', value: 'bullish' });

    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/trades/:id/close', () => {
  async function createTrade(token) {
    const res = await request(app)
      .post('/api/trades')
      .set('Authorization', `Bearer ${token}`)
      .send({ mercado: 'NQ', direccion: 'LONG', fecha: '2026-08-14', sesion: 'NY AM' });
    return res.body.trade;
  }

  it('rejects closing a trade that is still en_progreso', async () => {
    const token = await registerAndLogin('close1@example.com');
    const trade = await createTrade(token);

    const res = await request(app)
      .patch(`/api/trades/${trade._id}/close`)
      .set('Authorization', `Bearer ${token}`)
      .send({ resultado: '+2R', emocion: 'confiado' });

    expect(res.status).toBe(400);
  });

  it('closes a trade once its checklist flow has finished', async () => {
    const token = await registerAndLogin('close2@example.com');
    const trade = await createTrade(token);

    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'dailyBias', value: 'bullish' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'keyLevels', value: 'NY AM open' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'pdArray', value: 'FVG' });
    await request(app)
      .patch(`/api/trades/${trade._id}/checklist`)
      .set('Authorization', `Bearer ${token}`)
      .send({ field: 'sweepLiquidez', value: false });

    const res = await request(app)
      .patch(`/api/trades/${trade._id}/close`)
      .set('Authorization', `Bearer ${token}`)
      .send({ resultado: '-1R', emocion: 'impulsivo' });

    expect(res.status).toBe(200);
    expect(res.body.trade.resultado).toBe('-1R');
    expect(res.body.trade.emocion).toBe('impulsivo');
  });

  it('rejects an invalid emocion value', async () => {
    const token = await registerAndLogin('close3@example.com');
    const trade = await createTrade(token);
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'dailyBias', value: 'bullish' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'keyLevels', value: 'x' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'pdArray', value: 'FVG' });
    await request(app).patch(`/api/trades/${trade._id}/checklist`).set('Authorization', `Bearer ${token}`).send({ field: 'sweepLiquidez', value: false });

    const res = await request(app)
      .patch(`/api/trades/${trade._id}/close`)
      .set('Authorization', `Bearer ${token}`)
      .send({ resultado: '-1R', emocion: 'furioso' });

    expect(res.status).toBe(400);
  });
});
