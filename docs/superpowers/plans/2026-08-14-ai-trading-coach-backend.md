# AI Trading Coach — Backend (API) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Express + MongoDB + Claude backend for the AI Trading Coach: auth, trades, a deterministic Score Engine, and a Claude-driven conversational checklist that follows the trader's existing ICT plan.

**Architecture:** Express API with JWT auth, Mongoose models (`User`, `Trade`), a pure-JS Score Engine, a `checklistFlow` service that decides "the next question" and validates writes, and a `claudeClient` orchestrator that lets Claude fill exactly one checklist field per turn via tool use. No frontend in this plan — verified via Jest/Supertest and manual curl calls.

**Tech Stack:** Node.js, Express 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, `@anthropic-ai/sdk`, Jest, Supertest, `mongodb-memory-server`.

## Global Constraints

- Backend lives under `app/server/` in this repo (`JOURNALTRADES`), separate from the existing `dashboard/` and `docs/` (Notion system stays untouched).
- CommonJS modules (`require`/`module.exports`) throughout — no ESM, no bundler needed for the server.
- Use `bcryptjs`, not `bcrypt` (pure JS — avoids native build tooling on Windows).
- MongoDB is the only datastore. No Notion calls anywhere in this backend.
- Tests use `mongodb-memory-server` for anything touching Mongo — never connect to a real database in tests.
- Claude API calls in tests are always mocked — never hit the real Anthropic API from a test.
- Anthropic model id: `claude-sonnet-5`.
- Score/estado computation never depends on Claude responding correctly (per spec's error-handling section).
- Checklist boolean fields are tri-state: `undefined` (not yet asked), `true`, or `false` — never default them to `false`.
- Every Express `async` route handler is wrapped in the `asyncHandler` utility added in Task 2 (`app/server/src/middleware/asyncHandler.js`), so thrown/rejected errors reach the global error middleware instead of hanging the request. All route tasks from Task 2 onward follow this pattern (amended after Task 2's review — see ledger).
- Mongo duplicate-key errors (`err.code === 11000`) are caught by the global error middleware and answered with 409, not left to crash or hang.
- Email values are normalized with `.toLowerCase().trim()` before every lookup or write.
- Regla de Oro #1 has no SMT/continuation exception: `sweepLiquidez === false` always rejects the trade outright (amended after the final whole-branch review found the exception was unreachable — the score engine and checklist flow both cut the flow before `smt` is ever asked). `PLAN_RULES_TEXT` and the design spec were updated to match; human partner decided to drop the exception rather than restructure the flow to ask `smt` first.
- Trades with `estado: 'rechazado'` still count toward the daily 2-trade cap (`tradesHoyDelUsuario`) — confirmed intentional, not a bug, after the final review flagged it for a decision.
- **Amended 2026-08-20 (post-merge):** the AI provider was swapped from Claude to **Google Gemini**
  (`gemini-2.5-flash`, via `@google/generative-ai`) — human partner does not want to pay for the
  Anthropic API. `app/server/src/services/claudeClient.js` now calls
  `aiClient.getGenerativeModel({...}).generateContent(...)` instead of
  `anthropicClient.messages.create(...)`; the injected client prop is `aiClient` everywhere
  (`index.js`, `trades.js`, tests), not `anthropicClient`. The single-field tool/function-call
  constraint is preserved (Gemini's `functionDeclarations` schema, one declaration per turn,
  now with an explicit typed schema per field instead of Anthropic's untyped `{}`). Env var is
  `GEMINI_API_KEY`, not `ANTHROPIC_API_KEY`. All 56 tests were updated and pass against the new
  provider. The Task 8/9 sections below still describe the original Claude-based code for
  historical record — they no longer match the file verbatim.
- Spec reference: `docs/superpowers/specs/2026-08-14-ai-trading-coach-design.md`.

---

## File Structure

```
app/server/
  package.json
  .env.example
  src/
    app.js                       # express() app factory, no listen(), no DB connect
    index.js                     # entrypoint: connects Mongo, sets up Anthropic client, listens
    db.js                        # connectDB(uri)
    models/
      User.js
      Trade.js
    middleware/
      auth.js                    # requireAuth JWT middleware
    routes/
      auth.js                    # POST /register, POST /login
      trades.js                  # trade CRUD + checklist + chat + close endpoints
    services/
      scoreEngine.js             # pure function: computeScore(checklist, tradesHoyDelUsuario)
      checklistFlow.js           # CHECKLIST_ORDER, getNextField, validateFieldWrite
      planRules.js                # PLAN_RULES_TEXT constant (from docs/plan-sesiones.md)
      claudeClient.js              # getCoachReply(...) orchestrator, CHECKLIST_QUESTIONS
  tests/
    setupTestDb.js                # shared mongodb-memory-server helpers
    health.test.js
    auth.test.js
    scoreEngine.test.js
    checklistFlow.test.js
    trades.test.js
    chat.test.js
```

---

### Task 1: Server scaffolding + health check

**Files:**
- Create: `app/server/package.json`
- Create: `app/server/.env.example`
- Create: `app/server/src/app.js`
- Create: `app/server/src/index.js`
- Create: `app/server/src/db.js`
- Test: `app/server/tests/health.test.js`

**Interfaces:**
- Produces: `app.js` exports `createApp()` returning an Express app with `GET /api/health` mounted. `db.js` exports `connectDB(uri)` returning a Promise that resolves once Mongoose is connected.

- [ ] **Step 1: Create `app/server/package.json`**

```json
{
  "name": "trading-coach-server",
  "version": "0.1.0",
  "private": true,
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "nodemon src/index.js",
    "test": "jest --runInBand"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.32.0",
    "bcryptjs": "^2.4.3",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "jsonwebtoken": "^9.0.2",
    "mongoose": "^8.5.0"
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "mongodb-memory-server": "^9.4.0",
    "nodemon": "^3.1.4",
    "supertest": "^7.0.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `cd app/server && npm install`
Expected: `node_modules/` created, no errors.

- [ ] **Step 3: Create `app/server/.env.example`**

```
MONGODB_URI=mongodb://127.0.0.1:27017/trading-coach
JWT_SECRET=change-me-in-.env
ANTHROPIC_API_KEY=sk-ant-your-key-here
PORT=4000
```

- [ ] **Step 4: Write the failing test for the health endpoint**

Create `app/server/tests/health.test.js`:

```js
const request = require('supertest');
const { createApp } = require('../src/app');

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `cd app/server && npx jest tests/health.test.js`
Expected: FAIL — `Cannot find module '../src/app'`

- [ ] **Step 6: Implement `app/server/src/app.js`**

```js
const express = require('express');
const cors = require('cors');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}

module.exports = { createApp };
```

- [ ] **Step 7: Run test to verify it passes**

Run: `cd app/server && npx jest tests/health.test.js`
Expected: PASS

- [ ] **Step 8: Implement `app/server/src/db.js`**

```js
const mongoose = require('mongoose');

async function connectDB(uri) {
  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = { connectDB };
```

- [ ] **Step 9: Implement `app/server/src/index.js`**

```js
require('dotenv').config();
const { createApp } = require('./app');
const { connectDB } = require('./db');
const Anthropic = require('@anthropic-ai/sdk');

async function main() {
  await connectDB(process.env.MONGODB_URI);

  const app = createApp();
  app.locals.anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const port = process.env.PORT || 4000;
  app.listen(port, () => {
    console.log(`trading-coach-server listening on port ${port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

- [ ] **Step 10: Commit**

```bash
git add app/server/package.json app/server/.env.example app/server/src/app.js app/server/src/index.js app/server/src/db.js app/server/tests/health.test.js
git commit -m "feat(server): scaffold Express app with health check"
```

---

### Task 2: User model + auth routes (register/login)

**Files:**
- Create: `app/server/tests/setupTestDb.js`
- Create: `app/server/src/models/User.js`
- Create: `app/server/src/routes/auth.js`
- Modify: `app/server/src/app.js`
- Test: `app/server/tests/auth.test.js`

**Interfaces:**
- Consumes: `createApp()` from Task 1.
- Produces: `User` model with fields `email, passwordHash, name`. Routes `POST /api/auth/register` (body: `email, password, name` → 201 `{ token, user: { id, email, name } }`), `POST /api/auth/login` (body: `email, password` → 200 `{ token, user }` or 401).

- [ ] **Step 1: Create the shared test DB helper `app/server/tests/setupTestDb.js`**

```js
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

let mongod;

async function startTestDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}

async function stopTestDb() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

module.exports = { startTestDb, stopTestDb, clearTestDb };
```

- [ ] **Step 2: Write the failing test for register/login**

Create `app/server/tests/auth.test.js`:

```js
const request = require('supertest');
const { createApp } = require('../src/app');
const { startTestDb, stopTestDb, clearTestDb } = require('./setupTestDb');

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
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd app/server && npx jest tests/auth.test.js`
Expected: FAIL — route `/api/auth/register` returns 404 (not mounted yet).

- [ ] **Step 4: Implement `app/server/src/models/User.js`**

```js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
```

- [ ] **Step 5: Implement `app/server/src/routes/auth.js`**

```js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

function toPublicUser(user) {
  return { id: user._id.toString(), email: user.email, name: user.name };
}

router.post('/register', async (req, res) => {
  const { email, password, name } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    return res.status(409).json({ error: 'Ese email ya está registrado' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ email, passwordHash, name });

  res.status(201).json({ token: signToken(user), user: toPublicUser(user) });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });
  if (!user) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }

  res.json({ token: signToken(user), user: toPublicUser(user) });
});

module.exports = router;
```

- [ ] **Step 6: Mount the auth router in `app/server/src/app.js`**

```js
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);

  return app;
}

module.exports = { createApp };
```

- [ ] **Step 7: Set `JWT_SECRET` for the test run and run tests**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/auth.test.js`
(Windows PowerShell: `$env:JWT_SECRET="test-secret"; npx jest tests/auth.test.js`)
Expected: PASS (all 4 tests)

- [ ] **Step 8: Commit**

```bash
git add app/server/tests/setupTestDb.js app/server/src/models/User.js app/server/src/routes/auth.js app/server/src/app.js app/server/tests/auth.test.js
git commit -m "feat(server): add user model and register/login routes"
```

---

### Task 3: Auth middleware (`requireAuth`)

**Files:**
- Create: `app/server/src/middleware/auth.js`
- Modify: `app/server/src/app.js`
- Test: `app/server/tests/auth.test.js` (extend)

**Interfaces:**
- Consumes: `JWT_SECRET` env var, `signToken`'s payload shape `{ sub: userId }` from Task 2.
- Produces: `requireAuth` Express middleware that sets `req.user = { id }` on success, or responds 401. Test route `GET /api/_protected` (added only for this test) exists via a small test-only app helper.

- [ ] **Step 1: Write the failing test**

Append to `app/server/tests/auth.test.js`:

```js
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
```

(This references `GET /api/trades`, which does not exist yet — it will be added in Task 4 and mounted behind `requireAuth`. This test intentionally fails until both this task and Task 4 land.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/auth.test.js`
Expected: FAIL — `GET /api/trades` returns 404, not 401.

- [ ] **Step 3: Implement `app/server/src/middleware/auth.js`**

```js
const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Falta el token de autenticación' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

module.exports = { requireAuth };
```

- [ ] **Step 4: Leave this test red for now**

This task's test will only go green once Task 4 mounts `/api/trades` behind `requireAuth`. Do not fake a route here — proceed to Task 4, which completes this test.

- [ ] **Step 5: Commit**

```bash
git add app/server/src/middleware/auth.js app/server/tests/auth.test.js
git commit -m "feat(server): add requireAuth JWT middleware"
```

---

### Task 4: Trade model + create/list/get endpoints

**Files:**
- Create: `app/server/src/models/Trade.js`
- Create: `app/server/src/routes/trades.js`
- Modify: `app/server/src/app.js`
- Test: `app/server/tests/trades.test.js`

**Interfaces:**
- Consumes: `requireAuth` from Task 3, `User` model from Task 2.
- Produces: `Trade` model matching the spec's data model. Routes (all behind `requireAuth`): `POST /api/trades` (create empty trade for `req.user.id`, body: `{ mercado, direccion, fecha, sesion }` → 201), `GET /api/trades` (list trades for `req.user.id`, newest first), `GET /api/trades/:id` (single trade, 404 if not owned by `req.user.id`).

- [ ] **Step 1: Write the failing tests**

Create `app/server/tests/trades.test.js`:

```js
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
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/trades.test.js tests/auth.test.js`
Expected: FAIL — `/api/trades` not mounted (404s where 201/200/404-with-body expected, and the Task 3 auth test still red).

- [ ] **Step 3: Implement `app/server/src/models/Trade.js`**

```js
const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: { type: String, required: true },
    ts: { type: Date, default: Date.now },
  },
  { _id: false }
);

const checklistSchema = new mongoose.Schema(
  {
    dailyBias: { type: String, enum: ['bullish', 'bearish'] },
    keyLevels: { type: String },
    pdArray: { type: String, enum: ['CISD', 'OB', 'FVG', 'IFVG', 'FIBO OTE', 'WICK CE', 'MMXM'] },
    sweepLiquidez: { type: Boolean },
    secuenciaReversion: { type: String },
    entradaOTE: { type: Boolean },
    confluencias: { type: Number },
    premiumDescuento: { type: Boolean },
    smt: { type: Boolean },
    fomo: { type: Boolean },
  },
  { _id: false }
);

const tradeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mercado: { type: String, required: true },
    direccion: { type: String, enum: ['LONG', 'SHORT'], required: true },
    fecha: { type: String, required: true },
    sesion: { type: String, required: true },
    checklist: { type: checklistSchema, default: () => ({}) },
    score: { type: Number },
    estado: { type: String, enum: ['en_progreso', 'aprobado', 'rechazado'], default: 'en_progreso' },
    resultado: { type: String },
    emocion: { type: String, enum: ['confiado', 'temeroso', 'ansioso', 'impulsivo'] },
    chatLog: { type: [chatMessageSchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Trade', tradeSchema);
```

- [ ] **Step 4: Implement `app/server/src/routes/trades.js`**

```js
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const Trade = require('../models/Trade');

const router = express.Router();

router.use(requireAuth);

router.post('/', async (req, res) => {
  const { mercado, direccion, fecha, sesion } = req.body;

  const trade = await Trade.create({
    userId: req.user.id,
    mercado,
    direccion,
    fecha,
    sesion,
  });

  res.status(201).json({ trade });
});

router.get('/', async (req, res) => {
  const trades = await Trade.find({ userId: req.user.id }).sort({ createdAt: -1 });
  res.json({ trades });
});

router.get('/:id', async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }
  res.json({ trade });
});

module.exports = router;
```

- [ ] **Step 5: Mount the trades router in `app/server/src/app.js`**

```js
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const tradesRoutes = require('./routes/trades');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/trades', tradesRoutes);

  return app;
}

module.exports = { createApp };
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/trades.test.js tests/auth.test.js`
Expected: PASS (all tests in both files, including the Task 3 middleware tests)

- [ ] **Step 7: Commit**

```bash
git add app/server/src/models/Trade.js app/server/src/routes/trades.js app/server/src/app.js app/server/tests/trades.test.js
git commit -m "feat(server): add Trade model and create/list/get endpoints"
```

---

### Task 5: Score Engine (pure function)

**Files:**
- Create: `app/server/src/services/scoreEngine.js`
- Test: `app/server/tests/scoreEngine.test.js`

**Interfaces:**
- Produces: `computeScore(checklist, tradesHoyDelUsuario)` → `{ score: number, estado: 'aprobado' | 'rechazado' }`. No DB, no network — pure function.

- [ ] **Step 1: Write the failing tests**

Create `app/server/tests/scoreEngine.test.js`:

```js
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && npx jest tests/scoreEngine.test.js`
Expected: FAIL — `Cannot find module '../src/services/scoreEngine'`

- [ ] **Step 3: Implement `app/server/src/services/scoreEngine.js`**

```js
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/server && npx jest tests/scoreEngine.test.js`
Expected: PASS (7 tests)

- [ ] **Step 5: Commit**

```bash
git add app/server/src/services/scoreEngine.js app/server/tests/scoreEngine.test.js
git commit -m "feat(server): add pure-JS Score Engine"
```

---

### Task 6: Checklist flow service

**Files:**
- Create: `app/server/src/services/checklistFlow.js`
- Test: `app/server/tests/checklistFlow.test.js`

**Interfaces:**
- Produces: `CHECKLIST_ORDER` (array of 10 field names, see below), `getNextField(checklist)` → field name string or `null`, `validateFieldWrite(checklist, field, value)` → throws `Error` if the write is invalid, otherwise returns nothing.
- Field order: `dailyBias, keyLevels, pdArray, sweepLiquidez, secuenciaReversion, entradaOTE, confluencias, premiumDescuento, smt, fomo` (matches the spec's 7-step model expanded to the 10 checklist fields).

- [ ] **Step 1: Write the failing tests**

Create `app/server/tests/checklistFlow.test.js`:

```js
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && npx jest tests/checklistFlow.test.js`
Expected: FAIL — `Cannot find module '../src/services/checklistFlow'`

- [ ] **Step 3: Implement `app/server/src/services/checklistFlow.js`**

```js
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/server && npx jest tests/checklistFlow.test.js`
Expected: PASS (11 tests)

- [ ] **Step 5: Commit**

```bash
git add app/server/src/services/checklistFlow.js app/server/tests/checklistFlow.test.js
git commit -m "feat(server): add checklistFlow service (next-question + validation)"
```

---

### Task 7: Manual checklist edit endpoint (escape hatch)

**Files:**
- Modify: `app/server/src/routes/trades.js`
- Test: `app/server/tests/trades.test.js` (extend)

**Interfaces:**
- Consumes: `getNextField`, `validateFieldWrite` from Task 6; `computeScore` from Task 5.
- Produces: `PATCH /api/trades/:id/checklist` (body: `{ field, value }`) → 200 with updated trade, or 400 if the write is invalid (via `validateFieldWrite`'s thrown error), or 404 if the trade isn't owned by the caller. When the checklist becomes complete (or is cut off by Regla de Oro #1), the endpoint computes and stores `score`/`estado`.

- [ ] **Step 1: Write the failing tests**

Append to `app/server/tests/trades.test.js`:

```js
const { computeScore } = require('../src/services/scoreEngine');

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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/trades.test.js`
Expected: FAIL — `PATCH /api/trades/:id/checklist` route does not exist (404 where 200/400 expected).

- [ ] **Step 3: Add the checklist endpoint to `app/server/src/routes/trades.js`**

Add these requires at the top:

```js
const { getNextField, validateFieldWrite } = require('../services/checklistFlow');
const { computeScore } = require('../services/scoreEngine');
```

Add this route after `GET /:id`:

```js
router.patch('/:id/checklist', async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }

  const { field, value } = req.body;

  try {
    validateFieldWrite(trade.checklist.toObject(), field, value);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  trade.checklist[field] = value;

  if (getNextField(trade.checklist.toObject()) === null) {
    const tradesHoyDelUsuario = await Trade.countDocuments({
      userId: req.user.id,
      fecha: trade.fecha,
      estado: { $in: ['aprobado', 'rechazado'] },
      _id: { $ne: trade._id },
    });
    const { score, estado } = computeScore(trade.checklist.toObject(), tradesHoyDelUsuario);
    trade.score = score;
    trade.estado = estado;
  }

  await trade.save();
  res.json({ trade });
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/trades.test.js`
Expected: PASS (all tests in the file)

- [ ] **Step 5: Commit**

```bash
git add app/server/src/routes/trades.js app/server/tests/trades.test.js
git commit -m "feat(server): add manual checklist edit endpoint (escape hatch)"
```

---

### Task 8: Claude orchestrator (`claudeClient`)

**Files:**
- Create: `app/server/src/services/planRules.js`
- Create: `app/server/src/services/claudeClient.js`
- Test: `app/server/tests/claudeClient.test.js`

**Interfaces:**
- Consumes: `getNextField` from Task 6 (caller passes `nextField` in, this service doesn't compute it itself).
- Produces: `CHECKLIST_QUESTIONS` (object keyed by field name), `getCoachReply({ anthropicClient, nextField, userMessage, planRules })` → `Promise<{ toolCall: { field, value } | null, text: string | null }>`. Never touches Mongo. `anthropicClient` is injected so tests can pass a mock.

- [ ] **Step 1: Write the failing tests**

Create `app/server/tests/claudeClient.test.js`:

```js
const { getCoachReply, CHECKLIST_QUESTIONS } = require('../src/services/claudeClient');

function mockClientReturning(content) {
  return { messages: { create: jest.fn().mockResolvedValue({ content }) } };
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
    const anthropicClient = mockClientReturning([]);
    const result = await getCoachReply({ anthropicClient, nextField: null, userMessage: 'hola', planRules: 'reglas' });
    expect(result).toEqual({ toolCall: null, text: null });
    expect(anthropicClient.messages.create).not.toHaveBeenCalled();
  });

  it('extracts a tool call for the expected field from the Claude response', async () => {
    const anthropicClient = mockClientReturning([
      { type: 'text', text: '¿Cuál es tu Daily Bias?' },
      { type: 'tool_use', name: 'set_checklist_field', input: { value: 'bullish' } },
    ]);

    const result = await getCoachReply({ anthropicClient, nextField: 'dailyBias', userMessage: 'estoy alcista', planRules: 'reglas' });

    expect(result.toolCall).toEqual({ field: 'dailyBias', value: 'bullish' });
    expect(result.text).toBe('¿Cuál es tu Daily Bias?');
  });

  it('sends a tools array restricted to the current field only', async () => {
    const anthropicClient = mockClientReturning([{ type: 'text', text: 'ok' }]);

    await getCoachReply({ anthropicClient, nextField: 'pdArray', userMessage: 'FVG', planRules: 'reglas' });

    const call = anthropicClient.messages.create.mock.calls[0][0];
    expect(call.tools).toHaveLength(1);
    expect(call.tools[0].name).toBe('set_checklist_field');
    expect(call.model).toBe('claude-sonnet-5');
  });

  it('returns null toolCall when Claude replies without calling the tool', async () => {
    const anthropicClient = mockClientReturning([{ type: 'text', text: 'No entendí, ¿puedes aclarar?' }]);

    const result = await getCoachReply({ anthropicClient, nextField: 'dailyBias', userMessage: 'no sé', planRules: 'reglas' });

    expect(result.toolCall).toBeNull();
    expect(result.text).toBe('No entendí, ¿puedes aclarar?');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && npx jest tests/claudeClient.test.js`
Expected: FAIL — `Cannot find module '../src/services/claudeClient'`

- [ ] **Step 3: Implement `app/server/src/services/planRules.js`**

```js
const PLAN_RULES_TEXT = `
Reglas de Oro del trader:
1. Sin Sweep = Sin entrada (excepción: continuaciones confirmadas).
2. Máximo 2 trades/día EN TOTAL, cualquier sesión válida.
3. SHORT en Premium, LONG en Descuento (confirmar con FIBO).
4. Mínimo 2 confluencias (FIB+PDA o PDA+KEY OPEN).
5. Todo trade necesita liquidez sweep o SMT confirmado.
Todas las sesiones (Asia, Londres, NY AM, NY Lunch, NY PM) son igual de válidas.
`.trim();

module.exports = { PLAN_RULES_TEXT };
```

- [ ] **Step 4: Implement `app/server/src/services/claudeClient.js`**

```js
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

function fieldTool(field) {
  return {
    name: 'set_checklist_field',
    description: `Registra la respuesta del trader para el campo "${field}" del checklist ICT. Solo llama esta tool si el trader respondió claramente esa pregunta.`,
    input_schema: {
      type: 'object',
      properties: { value: {} },
      required: ['value'],
    },
  };
}

function buildSystemPrompt(nextField, planRules) {
  return [
    'Eres un coach de trading ICT estricto. Solo puedes preguntar y registrar UN campo del checklist a la vez.',
    `El campo que debes registrar ahora es "${nextField}".`,
    `Pregunta a hacer: ${CHECKLIST_QUESTIONS[nextField]}`,
    'Si el trader responde claramente a esa pregunta, llama la tool set_checklist_field con el valor extraído.',
    'Si el trader no responde claramente esa pregunta, no llames la tool: pide que aclare en texto.',
    `Reglas del plan del trader:\n${planRules}`,
  ].join('\n');
}

async function getCoachReply({ anthropicClient, nextField, userMessage, planRules }) {
  if (!nextField) {
    return { toolCall: null, text: null };
  }

  const response = await anthropicClient.messages.create({
    model: 'claude-sonnet-5',
    max_tokens: 400,
    system: buildSystemPrompt(nextField, planRules),
    messages: [{ role: 'user', content: userMessage }],
    tools: [fieldTool(nextField)],
  });

  const toolUseBlock = response.content.find((block) => block.type === 'tool_use');
  const textBlock = response.content.find((block) => block.type === 'text');

  return {
    toolCall: toolUseBlock ? { field: nextField, value: toolUseBlock.input.value } : null,
    text: textBlock ? textBlock.text : null,
  };
}

module.exports = { getCoachReply, CHECKLIST_QUESTIONS };
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd app/server && npx jest tests/claudeClient.test.js`
Expected: PASS (5 tests)

- [ ] **Step 6: Commit**

```bash
git add app/server/src/services/planRules.js app/server/src/services/claudeClient.js app/server/tests/claudeClient.test.js
git commit -m "feat(server): add Claude orchestrator with single-field tool use"
```

---

### Task 9: Chat endpoint wiring it all together

**Files:**
- Modify: `app/server/src/routes/trades.js`
- Test: `app/server/tests/chat.test.js`

**Interfaces:**
- Consumes: `getCoachReply` from Task 8, `getNextField`/`validateFieldWrite` from Task 6, `computeScore` from Task 5, `PLAN_RULES_TEXT` from Task 8.
- Produces: `POST /api/trades/:id/chat` (body: `{ message }`) → 200 `{ trade, coachText }`. Reads `req.app.locals.anthropicClient` (injected in tests via a fake Express app-level override, see below).

- [ ] **Step 1: Write the failing tests**

Create `app/server/tests/chat.test.js`:

```js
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

function setMockAnthropicResponse(content) {
  app.locals.anthropicClient = { messages: { create: jest.fn().mockResolvedValue({ content }) } };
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
  it('saves the checklist field when Claude calls the tool, and appends both chat messages', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);
    setMockAnthropicResponse([
      { type: 'text', text: '¿Cuál es tu Daily Bias?' },
      { type: 'tool_use', name: 'set_checklist_field', input: { value: 'bullish' } },
    ]);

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

  it('does not write the checklist when Claude replies without a tool call', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);
    setMockAnthropicResponse([{ type: 'text', text: 'No entendí, ¿puedes aclarar?' }]);

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'no sé' });

    expect(res.status).toBe(200);
    expect(res.body.trade.checklist.dailyBias).toBeUndefined();
    expect(res.body.coachText).toBe('No entendí, ¿puedes aclarar?');
  });

  it('keeps checklist/score intact and returns a graceful message when the Claude API call fails', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);
    app.locals.anthropicClient = { messages: { create: jest.fn().mockRejectedValue(new Error('network down')) } };

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'estoy alcista' });

    expect(res.status).toBe(200);
    expect(res.body.trade.checklist.dailyBias).toBeUndefined();
    expect(res.body.coachText).toMatch(/no pudo responder/i);
  });

  it('computes score and estado once the tool call completes the checklist', async () => {
    const token = await registerAndLogin();
    const trade = await createTrade(token);

    setMockAnthropicResponse([{ type: 'tool_use', name: 'set_checklist_field', input: { value: false } }]);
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

  it('returns 404 for a trade owned by another user', async () => {
    const tokenA = await registerAndLogin('a3@example.com');
    const tokenB = await registerAndLogin('b3@example.com');
    const trade = await createTrade(tokenA);
    setMockAnthropicResponse([{ type: 'text', text: 'hola' }]);

    const res = await request(app)
      .post(`/api/trades/${trade._id}/chat`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ message: 'hola' });

    expect(res.status).toBe(404);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/chat.test.js`
Expected: FAIL — `POST /api/trades/:id/chat` route does not exist (404).

- [ ] **Step 3: Add the chat endpoint to `app/server/src/routes/trades.js`**

Add these requires at the top (alongside the ones from Task 7):

```js
const { getCoachReply } = require('../services/claudeClient');
const { PLAN_RULES_TEXT } = require('../services/planRules');
```

Add this route after the checklist route:

```js
router.post('/:id/chat', async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }

  const { message } = req.body;
  trade.chatLog.push({ role: 'user', text: message, ts: new Date() });

  const nextField = getNextField(trade.checklist.toObject());
  let coachText;

  try {
    const { toolCall, text } = await getCoachReply({
      anthropicClient: req.app.locals.anthropicClient,
      nextField,
      userMessage: message,
      planRules: PLAN_RULES_TEXT,
    });

    if (toolCall) {
      validateFieldWrite(trade.checklist.toObject(), toolCall.field, toolCall.value);
      trade.checklist[toolCall.field] = toolCall.value;
    }

    coachText = text || '¿Puedes confirmar tu respuesta?';
  } catch (err) {
    coachText = 'El coach no pudo responder, tu progreso se guardó igual. Intenta de nuevo.';
  }

  trade.chatLog.push({ role: 'assistant', text: coachText, ts: new Date() });

  if (getNextField(trade.checklist.toObject()) === null) {
    const tradesHoyDelUsuario = await Trade.countDocuments({
      userId: req.user.id,
      fecha: trade.fecha,
      estado: { $in: ['aprobado', 'rechazado'] },
      _id: { $ne: trade._id },
    });
    const { score, estado } = computeScore(trade.checklist.toObject(), tradesHoyDelUsuario);
    trade.score = score;
    trade.estado = estado;
  }

  await trade.save();
  res.json({ trade, coachText });
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/chat.test.js`
Expected: PASS (5 tests)

- [ ] **Step 5: Run the full backend test suite**

Run: `cd app/server && JWT_SECRET=test-secret npx jest`
Expected: PASS — all test files green (health, auth, trades, scoreEngine, checklistFlow, claudeClient, chat).

- [ ] **Step 6: Commit**

```bash
git add app/server/src/routes/trades.js app/server/tests/chat.test.js
git commit -m "feat(server): wire chat endpoint to Claude orchestrator, checklist flow and score engine"
```

---

### Task 10: Close-trade endpoint

**Files:**
- Modify: `app/server/src/routes/trades.js`
- Test: `app/server/tests/trades.test.js` (extend)

**Interfaces:**
- Produces: `PATCH /api/trades/:id/close` (body: `{ resultado, emocion }`) → 200 with updated trade. `emocion` must be one of `confiado, temeroso, ansioso, impulsivo`. Only closable when `estado` is `aprobado` or `rechazado` (i.e., the checklist flow already finished) — 400 otherwise.

- [ ] **Step 1: Write the failing tests**

Append to `app/server/tests/trades.test.js`:

```js
describe('PATCH /api/trades/:id/close', () => {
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/trades.test.js`
Expected: FAIL — `PATCH /api/trades/:id/close` route does not exist (404).

- [ ] **Step 3: Add the close endpoint to `app/server/src/routes/trades.js`**

```js
const EMOCIONES_VALIDAS = ['confiado', 'temeroso', 'ansioso', 'impulsivo'];

router.patch('/:id/close', async (req, res) => {
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user.id });
  if (!trade) {
    return res.status(404).json({ error: 'Trade no encontrado' });
  }

  if (trade.estado === 'en_progreso') {
    return res.status(400).json({ error: 'No se puede cerrar un trade cuyo checklist aún está en progreso' });
  }

  const { resultado, emocion } = req.body;
  if (!EMOCIONES_VALIDAS.includes(emocion)) {
    return res.status(400).json({ error: `emocion inválida: ${emocion}` });
  }

  trade.resultado = resultado;
  trade.emocion = emocion;
  await trade.save();

  res.json({ trade });
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd app/server && JWT_SECRET=test-secret npx jest tests/trades.test.js`
Expected: PASS (all tests in the file)

- [ ] **Step 5: Run the full backend test suite one more time**

Run: `cd app/server && JWT_SECRET=test-secret npx jest`
Expected: PASS — every test file green.

- [ ] **Step 6: Commit**

```bash
git add app/server/src/routes/trades.js app/server/tests/trades.test.js
git commit -m "feat(server): add close-trade endpoint"
```

---

## Manual verification (after Task 10)

Once all tests pass, do a quick end-to-end sanity check with a real (or MongoDB Atlas free-tier) database and a real Anthropic key:

```bash
cd app/server
cp .env.example .env   # fill in MONGODB_URI, JWT_SECRET, ANTHROPIC_API_KEY
npm run dev
```

Then in another terminal:

```bash
curl -X POST http://localhost:4000/api/auth/register -H "Content-Type: application/json" -d '{"email":"arthur@example.com","password":"secret123","name":"Arthur"}'
```

Copy the returned `token` and use it to create a trade and send a chat message, confirming the coach asks about `dailyBias` first and the checklist updates as you reply.

## Next plan

Once this backend is verified end-to-end, write a follow-up plan (`docs/superpowers/specs/...` if the frontend needs its own design decisions, otherwise straight to `docs/superpowers/plans/...`) for the React frontend: login/register pages, the chat + live checklist screen, and the journal list — all consuming this API.
