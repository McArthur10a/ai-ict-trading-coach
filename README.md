# AI ICT Trading Coach

Un agente de trading construido desde cero (MERN + Google Gemini) cuyo objetivo no es encontrar
entradas, sino **asegurar que el trader ejecute su plan** — un coach conversacional que sigue tu
checklist ICT (Inner Circle Trader) campo por campo, más un journal con score determinístico.

## Arquitectura

```
React (Vite) + Tailwind CSS   →   Express API   →   Google Gemini (function calling)
                                        ↓
                                   MongoDB (users, trades)
```

- **`app/server/`** — API en Express + MongoDB. Auth (JWT), endpoints de trades, un Score Engine
  determinístico (reglas en JS puro, nunca depende de que la IA responda bien), y el orquestador
  de chat que deja a Gemini llenar el checklist un campo a la vez vía function calling.
- **`app/client/`** — Frontend en React. Login/registro, un Journal (lista de trades) y la
  pantalla de detalle de trade (chat con el coach + checklist en vivo + edición manual + cierre
  de trade).

## Cómo correrlo

### Backend

```bash
cd app/server
npm install
cp .env.example .env   # completa MONGODB_URI, JWT_SECRET, GEMINI_API_KEY
npm run dev
```

La API queda en `http://localhost:4000`.

### Frontend

```bash
cd app/client
npm install
npm run dev
```

La app queda en `http://localhost:5173` (espera que el backend esté corriendo en el puerto 4000).

## Tests

```bash
cd app/server && npm test
cd app/client && npm test
```

## Documentación de diseño

- [`docs/superpowers/specs/2026-08-14-ai-trading-coach-design.md`](docs/superpowers/specs/2026-08-14-ai-trading-coach-design.md) — spec del backend.
- [`docs/superpowers/specs/2026-08-20-ai-trading-coach-frontend-design.md`](docs/superpowers/specs/2026-08-20-ai-trading-coach-frontend-design.md) — spec del frontend.
- [`docs/superpowers/plans/2026-08-14-ai-trading-coach-backend.md`](docs/superpowers/plans/2026-08-14-ai-trading-coach-backend.md) — plan de implementación del backend (incluye el cambio de proveedor de IA de Claude a Gemini).
- [`docs/superpowers/plans/2026-08-20-ai-trading-coach-frontend.md`](docs/superpowers/plans/2026-08-20-ai-trading-coach-frontend.md) — plan de implementación del frontend.

## Estado

MVP funcional, probado en vivo contra MongoDB Atlas y Google Gemini (tier gratis). Sin deploy
online todavía — corre en local mientras se valida el concepto.
