# TELLBREAK — Engineering & Deployment Readiness Report

**Status:** Refactored for independent frontend/backend package management, added HTTP room/session APIs, and added the player-facing rules page. Backend and frontend were installed, tested, audited, and the frontend was built locally. A local backend + Vite proxy smoke test passed. No Vercel, Render, or live PostgreSQL deployment has been performed in this workspace.

## 1. Repository architecture

The repository root now contains application folders, shared documentation, and `.gitignore` only. Root `package.json`, root `package-lock.json`, root `node_modules`, root build output, and old delivery archives were removed. No workspace manager or root npm scripts were introduced.

- `backend/` owns its package manifest, lockfile, dependencies, tests, environment template, server, API, Socket.IO handlers, game engine, and persistence adapter.
- `frontend/` owns its package manifest, lockfile, dependencies, tests, Vite configuration, API/socket clients, pages, and environment template.
- Frontend pages now include Home, Lobby, Game, and HowToPlay; `LockTrack` is a shared component. App/session/event orchestration remains in `frontend/src/main.jsx` to preserve the existing behavior.
- Real environment files, dependency folders, build output, cache, logs, and zip archives are not source files and are ignored/not part of the delivered source structure.

Current source/documentation outline:

```text
TellBreak/
├── backend/
│   ├── test/ (including REST and Socket.IO integration tests)
│   ├── apiRoutes.js
│   ├── corsPolicy.js
│   ├── game and room modules (*.js)
│   ├── server.js
│   ├── socketHandlers.js
│   ├── persistence.js
│   ├── schema.sql
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   └── README.md
├── frontend/
│   ├── src/api/ (config, HTTP client, Socket.IO client, safe session storage)
│   ├── src/components/LockTrack.jsx
│   ├── src/pages/ (Home, Lobby, Game, HowToPlay)
│   ├── src/main.jsx, lockState.js, style.css
│   ├── test/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   └── Vite/Tailwind configuration and README
├── .gitignore
├── README.md
├── DEVELOPMENT.md
├── LOCAL_DEV.md
├── DEPLOYMENT.md
├── ENGINEERING_REPORT.md
└── CHANGELOG.md
```

Install, development, tests, and builds are run from the relevant application directory only. `npm ci` was run successfully in each application directory. The root-level npm package manager is not needed.

## 2. Backend

### Runtime and deployment behavior

- One Node HTTP server hosts Express and Socket.IO.
- Listens on `process.env.PORT` (local default `3000`) and binds to `0.0.0.0`.
- `GET /health` returns a timestamped service status without database, player, or secret data.
- Graceful SIGTERM/SIGINT shutdown closes Socket.IO, timers, the HTTP server, and the optional PostgreSQL pool.
- Unexpected shutdown paths emit structured event logs without logging request bodies, player tokens, private game state, or exception details.
- Node 20.6+ is required for the built-in `.env` loading used by the backend start scripts.

### HTTP API

Bearer-token-authenticated endpoints are implemented in `backend/apiRoutes.js`:

- `GET /health`
- `POST /api/rooms` — creates a room/session.
- `POST /api/rooms/:code/join` — joins or resumes an available seat.
- `GET /api/rooms/:code` — permitted public room information.
- `GET /api/rooms/:code/state` — requesting player's filtered active state or completed history.
- `POST /api/rooms/:code/ready` — updates readiness and broadcasts the public room update.
- `POST /api/rooms/:code/start` — host-only start; live briefings and phases still arrive via Socket.IO.

HTTP errors use structured `{ error: { code, message } }` responses. Request bodies are validated, payload sizes are limited, and room creation/join requests are rate-limited. Bearer tokens are accepted in `Authorization`, not URLs. REST state returns only the authorized player's private view during an active match.

### CORS and Socket.IO

- HTTP and Socket.IO use the same exact-origin policy from `ALLOWED_ORIGIN` and/or `FRONTEND_URL`.
- Production refuses to start without a configured frontend origin. Localhost origins are added only in development.
- HTTP preflight allows `Authorization` and `Content-Type`; credentials/cookies are not enabled.
- Socket.IO supports polling and WebSocket upgrades. Socket handshake origin is checked separately; CORS is not treated as authentication.
- Existing `room:*`, `game:*`, `chat:*`, and `mole:*` event contracts remain in place.

### Persistence

`DATABASE_URL` is optional. `PgStore` uses parameterized SQL and initializes the tables represented in `backend/schema.sql`. Database initialization fails fast if a configured database cannot initialize; runtime persistence failures are logged with redacted structured events. PostgreSQL stores room/seat metadata and completed history only. Active game state and reconnection sessions remain in process memory and are not restored after a server restart. Run a single Render instance until shared state and an appropriate Socket.IO adapter are added.

## 3. Frontend

- Centralized configuration is in `frontend/src/api/config.js`; production requires both `VITE_API_URL` and `VITE_SOCKET_URL` to be HTTPS origin URLs.
- `httpClient.js` adds JSON handling, Bearer authorization, user-safe errors, and network failure handling.
- `socket.js` creates a reconnecting client and removes listeners on cleanup.
- Vite proxies `/api`, `/health`, and `/socket.io` (including WebSocket upgrades) to the development backend. Production calls use the configured Render origin.
- Room create/join, readiness, start, health, and state restoration now use real HTTP requests. Active gameplay/chat/events remain Socket.IO-based.
- The How to Play page is accessible from the landing page and lobby using the global navigation. It covers 2–3-player cooperative and 4–6-player Mole games, private/public clues, actions, alarm, accusation, Jam, and outcomes.
- Home, Lobby, and Game screens are extracted into `frontend/src/pages/`. The visual lock state component is in `frontend/src/components/LockTrack.jsx`.
- Post-archive regression review found `clearSavedSession()` recursively calling itself instead of removing the localStorage key. This could stall/crash the UI when clearing a saved or expired session. It now lives in `frontend/src/api/sessionStore.js`, calls `removeItem()` defensively, and has regression tests for clearing, malformed JSON, and storage failures.
- The user-facing version labels are now `V1.1`. `CHANGELOG.md` records this as the first tracked update after the `V1.0` baseline; it does not claim a precise count of every earlier experimental edit.

## 4. Game logic and hidden-information protection

### Number distribution

Every player receives exactly six unique values from 1–12; a value may be present in more than one player's hand. The four distinct true lock values are distributed as follows, with the Mole remaining decoy-only:

| Seats | True-number ownership |
|---|---|
| 2 | 2 per player |
| 3 | 2, 1, 1 |
| 4 | Among the three Crew players: 2, 1, 1; Mole: 0 |
| 5 | Four distinct Crew players receive one each; Mole: 0 |
| 6 | Four distinct Crew players receive one each; the remaining Crew player and Mole receive 0 |

Remaining slots use decoys, each hand is shuffled, and no hand contains duplicates. The solution is generated and validated before the deal so each true answer is guaranteed to be held by Crew. Clue generation still evaluates the same full 1–12 puzzle space, and integration tests verify clue truth and key ownership.

### Open-lock submissions

- The action selector marks already-open locks disabled and prevents choosing them; a stale selected lock moves to a sealed lock after state updates.
- The engine checks lock status before recording the action. An attempt against an already-open lock returns a retryable result and does not change alarm or action state.
- The Socket.IO acknowledgement is private and includes current public lock states so the client can recover from stale UI state. The player can submit another valid action in that round.

### Security

The backend remains authoritative for role assignment, clue generation, number ownership, action validation, timers, alarms, scoring, and history. Active public state omits the full solution and other players' roles/hands/private clues. REST room/state endpoints require the seat's bearer token; active game state is filtered to that owner. Full hands, roles, private clues, and solution are sent only in terminal history to room participants.

## 5. Verification completed locally

The commands were run independently inside `backend/` and `frontend/`; no root npm command was used.

- Backend `npm ci`: passed.
- Backend `npm test`: **21 passed, 0 failed**.
- Backend `npm audit`: **0 vulnerabilities**.
- Frontend `npm ci`: passed.
- Frontend `npm test`: **11 passed, 0 failed**. Includes regression coverage for saving, loading, clearing, malformed, and unavailable browser storage.
- Frontend `npm run build`: passed.
- Frontend `npm audit`: **0 vulnerabilities**.
- Backend startup: passed on a test port, bound to `0.0.0.0`; `/health` returned the expected JSON.
- HTTP CORS smoke test: configured origin allowed; unapproved origin received 403.
- Socket.IO polling handshake: succeeded.
- Local Vite proxy smoke test: frontend served successfully; `/health` and `POST /api/rooms` proxied to the backend; Socket.IO polling handshake also proxied successfully.
- REST/Socket integration test: creates and joins through HTTP, attaches seats through Socket.IO, readies/starts through HTTP, verifies both private briefings and confirms owner-filtered HTTP game-state responses.
- Number-deal tests sweep 150 deterministic seeds for each player count 2–6. Clue/game tests continue to cover privacy and gameplay invariants. An added lifecycle test verifies that HTTP-created pending seats are reclaimed when the browser never attaches its Socket.IO connection.

Not verified here: an automated browser-driver session across responsive layouts; a live PostgreSQL instance; or any live Vercel/Render deployment.

## 6. Deployment configuration still required

### Render backend

- Root Directory: `backend`
- Build Command: `npm ci`
- Start Command: `npm start`
- Health Check Path: `/health`
- Set `NODE_ENV=production` and `ALLOWED_ORIGIN` to the exact deployed Vercel origin (or use `FRONTEND_URL`). Render supplies `PORT`.
- Add `DATABASE_URL` only if using Render PostgreSQL. Keep it in Render environment settings, never in frontend configuration.

### Vercel frontend

- Root Directory: `frontend`
- Install Command: `npm ci`
- Build Command: `npm run build`
- Output Directory: `dist`
- Set both `VITE_API_URL` and `VITE_SOCKET_URL` to the Render HTTPS origin; these are public build-time settings, not secrets.

**Production connectivity status:** not tested. The Render service, Vercel project, production origins, and database credentials must be configured by the project owner, then verified against the deployed URLs.

## 7. Remaining limitations / next work

1. Active matches remain in memory and are lost on backend restart or instance replacement; PostgreSQL currently does not restore them.
2. Do not scale to multiple Render instances without shared room/game state and a compatible Socket.IO adapter.
3. Run a live-browser two-session smoke test after deployment; include mobile layout, reconnect, Mole, accusation/Jam, rematch, and open-lock race checks.
4. Test PostgreSQL against a provisioned Render database and verify its TLS setting for the chosen endpoint.
5. Add browser-driven UI tests for the How to Play navigation and user-facing reconnect/error flows if CI coverage is required.
