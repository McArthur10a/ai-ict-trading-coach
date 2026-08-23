# AI Trading Coach — Frontend (React) — Diseño

## Contexto

El backend (Express + MongoDB + Gemini) ya está construido, mergeado a `main`, y probado en vivo
end-to-end: auth, trades, checklist conversacional y manual, score determinístico, cierre de
trade. Ver `docs/superpowers/specs/2026-08-14-ai-trading-coach-design.md` (spec original) y
`docs/superpowers/plans/2026-08-14-ai-trading-coach-backend.md` (plan + amendments, incluyendo el
swap de proveedor de IA de Claude a Google Gemini).

Este documento diseña el **frontend en React** que consume esa API. Sin frontend hoy — todo se
probó por `curl`. El objetivo es una interfaz real para las 3 funciones ya existentes en el
backend: autenticación, chat/checklist conversacional por trade, y journal de trades.

- Solo escritorio por ahora — sin diseño responsive para móvil en este MVP.
- Estilo visual: oscuro, tipo terminal de trading (fondo oscuro, verde/rojo para
  aprobado/rechazado, tipografía monoespaciada para números).
- Sin librería de estado pesada (Redux, TanStack Query) — el alcance (3 pantallas) no lo justifica.
- El cierre de un trade (resultado + emoción) ocurre **en cualquier momento después**, desde el
  Journal o el detalle del trade — no inmediatamente al terminar el checklist, porque el resultado
  real de un trade (+2R, -1R) solo se conoce horas después de que el trade jugó.

## Arquitectura

```
React (Vite) + Tailwind CSS + react-router-dom
        ↓ fetch (JSON + JWT en header Authorization)
Express API (app/server/, ya construida)
```

- **Vite** como build tool (rápido, estándar para React en 2026).
- **Tailwind CSS** para estilos — clases utilitarias, sin CSS escrito a mano salvo la config del
  tema oscuro (paleta de colores en `tailwind.config.js`).
- **react-router-dom** para el ruteo del lado del cliente.
- **Context de React** (no Redux) para la sesión de auth (token + usuario).
- Cliente API delgado (`fetch` envuelto), sin librería de data-fetching.

## Estructura de archivos

```
app/client/
  package.json
  index.html
  vite.config.js
  tailwind.config.js
  postcss.config.js
  src/
    main.jsx                    # entry point, monta <App /> con BrowserRouter
    App.jsx                     # define las rutas
    api/
      client.js                 # apiFetch(path, options) — fetch + JWT header + parseo de errores
      auth.js                   # register(), login() — llaman a /api/auth/*
      trades.js                 # listTrades(), createTrade(), getTrade(), patchChecklist(),
                                 #   sendChatMessage(), closeTrade() — llaman a /api/trades/*
    context/
      AuthContext.jsx            # AuthProvider + useAuth() — token, user, login/register/logout,
                                 #   persistido en localStorage
    components/
      ProtectedRoute.jsx         # redirige a /login si no hay sesión
      ChecklistPanel.jsx         # muestra los 10 campos del checklist con ✅/⬜ y su valor
      ChatPanel.jsx              # burbujas de chatLog + input de mensaje
      ManualEditPanel.jsx        # "escape hatch" — form para PATCH manual de un campo
      CloseTradeForm.jsx         # form de resultado + emoción
      TradeStatusBadge.jsx       # badge de color según estado (aprobado/rechazado/en_progreso)
    pages/
      LoginPage.jsx               # /login
      RegisterPage.jsx            # /register
      JournalPage.jsx             # /trades — lista de trades + botón "+ Nuevo trade"
      TradePage.jsx                # /trades/:id — checklist + chat + cierre (ver abajo)
  tests/
    api-client.test.jsx
    checklist-panel.test.jsx
```

## Páginas y flujo

### `/login` y `/register`

Formularios simples (email/password[/name]). Al enviar, llaman a `login()`/`register()` de
`AuthContext`, que a su vez llaman `POST /api/auth/login` / `POST /api/auth/register`. Éxito →
guarda `{ token, user }` en `localStorage` y en el contexto, redirige a `/trades`. Error → muestra
el mensaje de error de la API inline en el formulario (ej. "Credenciales inválidas").

### `/trades` — Journal (pantalla de inicio tras login)

`GET /api/trades` al montar. Tabla/lista con: mercado, fecha, sesión, dirección, `TradeStatusBadge`
(estado), score, resultado, emoción. Cada fila es un link a `/trades/:id`.

Botón **"+ Nuevo trade"** abre un mini-formulario inline (no una pantalla separada) con mercado,
dirección (LONG/SHORT), fecha, sesión → `POST /api/trades` → navega a `/trades/:id` del trade
recién creado.

### `/trades/:id` — Detalle de trade (chat + checklist + cierre)

Una sola pantalla que sirve tanto para un trade recién creado (checklist vacío, chat activo) como
para uno viejo (checklist completo, chat deshabilitado, posiblemente ya cerrado). `GET
/api/trades/:id` al montar.

Layout de dos columnas:
- **Columna izquierda — `ChecklistPanel`**: los 10 campos en el orden del "Modelo de entrada (7
  pasos)" (igual que el backend: dailyBias, keyLevels, pdArray, sweepLiquidez, secuenciaReversion,
  entradaOTE, confluencias, premiumDescuento, smt, fomo), cada uno con ✅ si tiene valor (mostrando
  el valor) o ⬜ si sigue `undefined`. Encima, el score y el estado una vez que el trade termina.
- **Columna derecha — `ChatPanel`**: burbujas de `chatLog` (usuario a la derecha, asistente a la
  izquierda), input + botón enviar en la parte de abajo. Al enviar, `POST
  /api/trades/:id/chat`, se agregan los mensajes devueltos y se refresca el `ChecklistPanel` con el
  `trade` actualizado que devuelve la respuesta. El input se deshabilita (con un aviso) cuando
  `trade.estado !== 'en_progreso'`.
- **`ManualEditPanel`** (colapsable, debajo del `ChecklistPanel`): un select para elegir cualquier
  campo del checklist + un input de valor (tipo texto/checkbox/número según el campo) + botón
  "Guardar" → `PATCH /api/trades/:id/checklist`. Sirve para corregir o avanzar sin depender del
  chat. Solo visible mientras `trade.estado === 'en_progreso'`.
- **`CloseTradeForm`**: se muestra en vez del `ChatPanel` (o debajo de él) cuando `trade.estado !==
  'en_progreso'` **y** `trade.resultado` es `null`/`undefined`. Campos: resultado (texto libre, ej.
  "+2R") y emoción (select: confiado/temeroso/ansioso/impulsivo) → `PATCH
  /api/trades/:id/close`. Una vez cerrado, se muestra el resultado y la emoción como texto
  informativo, sin form.

## Manejo de errores

- Cualquier respuesta no-2xx de la API se traduce a un mensaje inline en el componente que hizo la
  llamada (formulario de login, chat, etc.) — leído del campo `error` del cuerpo JSON que ya
  devuelve el backend.
- Una respuesta `401` en cualquier llamada (token expirado/inválido) dispara `logout()` del
  `AuthContext` y redirige a `/login`.
- El backend ya degrada con gracia las fallas de Gemini (devuelve 200 con un `coachText` de aviso)
  — el frontend simplemente muestra ese texto como si fuera un mensaje más del asistente, sin
  tratamiento especial.
- Fallas de red hacia el propio backend (servidor caído) muestran un mensaje genérico ("No se pudo
  conectar con el servidor") en vez de dejar el botón de envío colgado indefinidamente.

## Testing

Verificación principal: **probar la app en el navegador de verdad** contra el backend real (como
se hizo con el backend por `curl`) — login, crear trade, chatear hasta completarlo, usar el
escape hatch, cerrar el trade, ver el journal actualizado.

Tests automatizados (Vitest + React Testing Library), acotados a la lógica real, no a HTML estático:
- `api/client.js`: que agrega el header `Authorization` cuando hay token, que parsea el `error` del
  body en una respuesta no-2xx, y que un 401 dispara el logout callback.
- `ChecklistPanel`: dado un objeto `checklist` parcial, que renderiza ✅/⬜ correctamente por campo
  y en el orden correcto — es lógica pura de presentación, fácil de testear sin mockear red.

No se testea con mocks de Gemini/Mongo en el frontend — esa cobertura ya vive en el backend.

## Fuera de alcance (MVP)

Responsive/mobile, edición de campos base de un trade (mercado/dirección/fecha/sesión) después de
creado, borrado de trades, dashboard de estadísticas (lo sigue haciendo el sistema viejo de
Notion), streaming en vivo del chat (indicador de "escribiendo..."), notificaciones push,
despliegue online (sigue corriendo local mientras se valida).
