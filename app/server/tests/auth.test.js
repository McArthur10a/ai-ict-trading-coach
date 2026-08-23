const request = require('supertest');
const { createApp } = require('../src/app');
const { startTestDb, stopTestDb, clearTestDb } = require('./setupTestDb');
const User = require('../src/models/User');
const bcrypt = require('bcryptjs');

const app = createApp();

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

afterEach(async () => {
  await clearTestDb();
});

describe('POST /api/auth/register', () => {
  it('creates a user and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'arthur@example.com', password: 'secret123', name: 'Arthur' });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user).toEqual({ id: expect.any(String), email: 'arthur@example.com', name: 'Arthur' });
  });

  it('rejects a duplicate email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'arthur@example.com', password: 'secret123', name: 'Arthur' });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'arthur@example.com', password: 'other123', name: 'Arthur 2' });

    expect(res.status).toBe(409);
  });

  it('handles concurrent registration attempts with the same email safely', async () => {
    const payload = { email: 'concurrent@example.com', password: 'secret123', name: 'Arthur' };

    const [resA, resB] = await Promise.all([
      request(app).post('/api/auth/register').send(payload),
      request(app).post('/api/auth/register').send(payload),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ password: 'secret123', name: 'Arthur' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when email is not a string', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 123, password: 'secret123', name: 'Arthur' });

    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for correct credentials', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'arthur@example.com', password: 'secret123', name: 'Arthur' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'arthur@example.com', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  it('rejects wrong password', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'arthur@example.com', password: 'secret123', name: 'Arthur' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'arthur@example.com', password: 'wrong' });

    expect(res.status).toBe(401);
  });

  it('logs in with different email casing', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'Arthur@Example.com', password: 'secret123', name: 'Arthur' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'arthur@example.com', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  it('returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'secret123' });

    expect(res.status).toBe(400);
  });

  it('returns 400 when email is not a string', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 123, password: 'secret123' });

    expect(res.status).toBe(400);
  });
});

describe('requireAuth middleware', () => {
  it('rejects requests without a token', async () => {
    const res = await request(app).get('/api/trades');
    expect(res.status).toBe(401);
  });

  it('rejects requests with an invalid token', async () => {
    const res = await request(app).get('/api/trades').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });
});
