# AI Trading Coach — Diseño (MVP)

## Contexto

Hoy el sistema ICT vive en Notion + un dashboard HTML autocontenido (`dashboard/coach-dashboard.html`)
que lee el Journal de Notion vía MCP y calcula KPIs. Este documento diseña un **agente de trading
construido desde cero** (stack MERN + Claude) cuyo objetivo no es encontrar entradas, sino
**asegurar que el trader ejecute su plan** (checklist ICT + reglas de oro de `docs/plan-sesiones.md`).

- MongoDB es la única fuente de verdad para el nuevo sistema. Notion **no** se usa en el MVP;
  queda como punto de extensión futuro (sync opcional hacia el Journal como respaldo visual).
- El proyecto se concibe con vocación de producto multi-usuario (SaaS) a futuro, aunque el MVP
  lo valida primero el propio autor. Por eso hay auth y aislamiento por usuario desde el día uno.
- Se corre en local (Node + MongoDB Atlas free tier o local) mientras se valida el MVP; no hay
  plan de deploy online todavía.

> **Nota post-implementación (2026-08-20):** el proveedor de IA se cambió de Claude a **Google
> Gemini** (`gemini-2.5-flash`, vía `@google/generative-ai`) por costo — Gemini tiene un tier
> gratis sin tarjeta de crédito. El resto de este documento sigue describiendo la arquitectura
> tal como se diseñó originalmente con Claude; el mecanismo de "tool use restringido a un campo
> por turno" es idéntico (Gemini lo llama "function calling"), solo cambió el cliente en
> `app/server/src/services/claudeClient.js` y la variable de entorno (`GEMINI_API_KEY` en vez de
> `ANTHROPIC_API_KEY`). Ver el plan de implementación para el detalle exacto del cambio.

## Arquitectura

```
React (Vite)  →  Express API (Node)  →  Claude API (coaching + tool use)
                        ↓
                   MongoDB (users, trades)
```

- **Frontend (React + Vite)**: login/registro, pantalla de "nuevo trade" (chat + resumen de
  checklist en vivo), journal/historial de trades pasados.
- **Backend (Express)**: auth (JWT), endpoints de trades, Score Engine (reglas en JS puro, sin
  IA), y el orquestador de la conversación con Claude (incluye tool use).
- **MongoDB**: colecciones `users` y `trades`.
- **Claude API**: la key vive solo en el backend; el frontend nunca la ve.

## Modelo de datos

```js
User {
  _id, email, passwordHash, name, createdAt
}

Trade {
  _id, userId,
  mercado, direccion, fecha, sesion,
  checklist: {
    dailyBias,        // "bullish" | "bearish"
    keyLevels,         // texto corto: qué open/PXH-PXL usa
    pdArray,            // "CISD" | "OB" | "FVG" | "IFVG" | "FIBO OTE" | "WICK CE" | "MMXM"
    sweepLiquidez,      // boolean — obligatorio, Regla de Oro #1
    secuenciaReversion,  // texto corto: rejection → CISD → PDA → retest
    entradaOTE,          // boolean — 0.62–0.79 fibo + OB/FVG dentro del OTE
    confluencias,          // número — mínimo 2 (Regla de Oro #4)
    premiumDescuento,        // boolean — coherente con dirección (Regla de Oro #3)
    smt,                       // boolean opcional si no hubo sweep directo
    fomo                        // boolean
  },
  score,                 // calculado por el Score Engine
  estado,                 // "aprobado" | "rechazado" | "en_progreso"
  resultado,               // +2R, -1R, etc. (se llena al cerrar el trade)
  emocion,                  // "confiado" | "temeroso" | "ansioso" | "impulsivo"
  chatLog: [{ role, text, ts }],
  createdAt
}
```

## Flujo conversacional (checklist guiado por la plantilla)

El chat es la única vía de entrada del checklist — no hay formulario de clicks. Claude pregunta
**en el orden del "Modelo de entrada (7 pasos)"** de `docs/plan-sesiones.md`, un campo a la vez:

1. Bias HTF (Daily/H4) → dirección
2. Key Levels (opens, PXH/PXL, sesión)
3. Objetivo + PD Array que soporta la hipótesis
4. Sweep de liquidez — **obligatorio, sin excepciones**; si no hubo sweep, Claude corta ahí y
   marca el setup como rechazado (Regla de Oro #1: "Sin Sweep = Sin entrada"). El motor de score
   corta el flujo inmediatamente en este punto y nunca llega a preguntar por SMT, así que la regla
   se simplificó para no prometer una excepción que el sistema determinístico no puede honrar.
5. Secuencia de reversión: Rejection → invalidación contraria → CISD → PDA a favor → retest
6. Entrada OTE (0.62–0.79 fibo + OB/FVG dentro del OTE)
7. Confluencias (mínimo 2 — FIB+PDA o PDA+KEY OPEN), Premium/Descuento coherente con dirección,
   SMT, y una pregunta directa de FOMO

**Mecanismo técnico**: en cada turno, Claude solo puede invocar una tool `set_checklist_field(field, value)`
correspondiente al campo que le tocaba preguntar — no interpreta el mensaje completo buscando
todos los campos posibles, solo extrae la respuesta a esa pregunta puntual. El backend decide cuál
es "la siguiente pregunta" según qué campos faltan en `checklist` y las Reglas de Oro, y guarda cada
respuesta apenas llega. Esto acota mucho el riesgo de mala interpretación frente a un chat 100% libre,
sin perder la naturalidad conversacional.

- Si Claude llama la tool con un valor ambiguo o el campo no aplica al turno actual, el backend
  rechaza la llamada y Claude debe volver a preguntar — nunca se escribe un valor no solicitado.
- Panel lateral de solo-lectura con edición manual como "escape hatch": si el trader necesita
  corregir un campo sin rehacer la conversación, puede editarlo ahí directamente. No es la vía
  principal, es solo para desatascar la conversación si hace falta.
- Al completar el checklist (o al ser rechazado por la Regla de Oro #1), se muestra un resumen:
  `Trade Guardian AI — Score 84/100 ✅Daily Bias ✅Liquidez ⚠️Falta SMT` y el estado
  aprobado/rechazado, igual que el `✅ Estado` que ya existe en el Journal de Notion.

## Score Engine

Reglas en JS puro (sin IA). Los campos booleanos del checklist son tri-estado (`undefined` =
todavía no preguntado, `true`/`false` = respondido) para no confundir "aún no llegamos a esa
pregunta" con "el trader respondió que no". El score solo se calcula y se muestra cuando la
conversación llega al resumen final (checklist completo o corte por Regla de Oro #1):

```js
if (checklist.sweepLiquidez === false) return { score: 0, estado: "rechazado" }; // Regla de Oro #1
if (checklist.confluencias < 2) score -= 30;                                     // Regla de Oro #4
if (!checklist.premiumDescuento) score -= 20;                                    // Regla de Oro #3
if (checklist.fomo) score -= 15;
if (tradesHoyDelUsuario >= 2) score -= 100;                                       // Regla de Oro #2 (máx 2/día)
```

El score y el estado (aprobado/rechazado) **nunca dependen de que Claude responda bien** — son
puro cálculo determinístico sobre los campos ya guardados en Mongo.

## Auth

JWT simple: `POST /api/auth/register`, `POST /api/auth/login`. Passwords con bcrypt. Middleware
que valida el token y aísla cada query de Mongo por `userId`. Sin OAuth de terceros en el MVP.

## Manejo de errores

- Si la Claude API falla o no responde: el checklist y el Score Engine siguen funcionando (no
  dependen de la IA); solo se pierde el comentario de coaching y se muestra un aviso discreto
  ("El coach no pudo responder, tu progreso se guardó igual. Intenta de nuevo.").
- Toda escritura de `checklist` se valida también en el backend (tipos, valores permitidos),
  no solo vía la tool de Claude — un cliente API directo no debe poder mandar campos inválidos.
- Llamadas a la tool `set_checklist_field` con un campo fuera de la pregunta actual se rechazan
  explícitamente (ver arriba).

## Testing

- Score Engine: tests unitarios puros (Jest) — es la pieza más crítica y no depende de red ni IA.
- Endpoints de auth y trades: tests de integración con `mongodb-memory-server`.
- Orquestador de chat: se testea con un mock del cliente de Anthropic (no se golpea la API real
  en tests), verificando que el backend rechaza tool calls fuera de la pregunta actual.

## Fuera de alcance (MVP)

Ver pantalla / detección automática de FVG, trading automático, integración con brokers,
sincronización real con Notion, OAuth de terceros, multi-idioma. Se dejan como extensiones futuras,
no como parte de este spec.
