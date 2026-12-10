# TELLBREAK backend

Node.js + Express + Socket.IO authoritative game server, with optional PostgreSQL persistence. All game rules and secret information live here. The Vercel frontend connects to the Render service's Socket.IO endpoint; the frontend is never trusted to decide a game result.

## Backend tree

```text
backend/
├── server.js              Express/HTTP/Socket.IO entry point, CORS, health, DB init
├── apiRoutes.js           Bearer-authenticated REST room/state API
├── corsPolicy.js          Exact-origin HTTP/Socket.IO CORS policy
├── socketHandlers.js      Validates client events, rate-limits, routes public/private emits
├── roomManager.js         Room capacity, host/readiness, server Mole selection, reconnect seats
├── playerManager.js       Anonymous player/session/socket identity and name sanitation
├── gameEngine.js          Transport-independent phases, actions, reveal, scoring, history
├── numberDistributor.js   Six-number hands, balanced key ownership, decoys, and Mole constraints
├── clueGenerator.js       Seedable solution/clue generation with reject-and-regenerate
├── clueValidator.js       Exact integer clue predicates and ordered-solution enumeration
├── moleManager.js         Jam use and disabled/observer state
├── accusationManager.js   One accusation and eligible-majority vote resolution
├── botManager.js          Filtered-view helper-bot decisions and tutorial text
├── timerManager.js        Server-owned phase countdowns and expiry callback
├── securityUtils.js       Cryptographic random source
├── persistence.js         Optional PostgreSQL room/history adapter
├── schema.sql             PostgreSQL table definitions
├── .env.example           Safe local environment template
├── README.md              Backend setup, contracts, and API documentation
├── package.json           Backend dependencies and start/test scripts
├── package-lock.json      Reproducible backend dependency tree
└── test/
    ├── core.test.js       Distribution and clue invariants over deterministic seeds
    ├── gameplay.test.js   State machine, scoring, Mole, disconnect and privacy rules
    ├── bot.test.js        Bot information boundary and action validity
    ├── socket.test.js     Real Socket.IO room/private-payload/security integration
    └── api.test.js        REST room lifecycle, CORS, and filtered-state integration
```

## Backend ↔ frontend communication

Lock state is represented once as `status: 'open' | 'sealed'` (not two opposite booleans). The same lock-state list is used in public state, round results, and final history; the frontend renders `open` as **OPENED** and `sealed` as **SEALED**.

The server listens on `PORT` (Render supplies it) and exposes `GET /health` plus the `/api/rooms` routes described below. Socket.IO is hosted at `/socket.io` for real-time play.

The browser's Socket.IO connection uses `VITE_SOCKET_URL` and the configured path. During local development, Vite proxies the same-origin path to this server. In production, the frontend connects directly to the Render HTTPS origin and negotiates WebSocket transport; Render's `ALLOWED_ORIGIN` must include the Vercel site origin.

Client commands are accepted only after the socket joins a room. The server derives player and room identity from the socket's server-side session, then checks payload shape, phase, deadline, room membership, role, number ownership, and duplicate-submission state. Public events go to the Socket.IO room; private briefing and action acknowledgements are sent only to the owning socket. The solution and all seats' private data are never present in active public state.

## Socket.IO contracts

### Client → server

`room:create`, `room:join`, `room:leave`, `room:ready`, `game:start`, `chat:send`, `game:submitAction`, `mole:jam`, `mole:accuse`, `mole:vote`, `game:requestState`.

### Server → client

`room:updated`, `game:started`, `game:briefing`, `game:phaseChanged`, `game:timerUpdated`, `chat:message`, `game:actionSubmitted`, `game:roundResult`, `game:alarmUpdated`, `mole:jammed`, `mole:accusationStarted`, `mole:accusationResult`, `game:ended`, `game:history`.

Two additional transport events are used: `room:session` (private seat/session token) and `server:error` (private rejected-request message). Payload details and private/public scopes are in the root `ENGINEERING_REPORT.md`.

## HTTP API

- `GET /health` — liveness response with service name and timestamp; no secrets or player state.
- `POST /api/rooms` — create a room and return a player session token plus public room data.
- `POST /api/rooms/:code/join` — join or resume a seat and return its session token and public room data.
- `GET /api/rooms/:code` — authenticated public room information.
- `GET /api/rooms/:code/state` — bearer-session-authenticated, owner-filtered active state or completed history.
- `POST /api/rooms/:code/ready` — update readiness; room update is broadcast through Socket.IO.
- `POST /api/rooms/:code/start` — host-only start; live briefing/phase events are sent over Socket.IO.

Mutating REST operations authenticate with `Authorization: Bearer <session token>`. REST responses never return other players' active hands, private clues, roles, or the active solution. CORS is configured for exact origins by `ALLOWED_ORIGIN` and/or `FRONTEND_URL`.

## Environment and commands

- `PORT`: HTTP listener; default 3000 locally.
- `ALLOWED_ORIGIN` / `FRONTEND_URL`: comma-separated exact browser origins; one is required when `NODE_ENV=production`.
- `DATABASE_URL`: optional PostgreSQL connection string. When absent, state uses in-memory fallback.
- `PGSSL=disable`: disable PG TLS only for a trusted local database that does not support TLS.

```bash
cd backend
npm install
npm run dev
npm start
npm test
```

See root `DEPLOYMENT.md` for Render configuration and `LOCAL_DEV.md` for the split local workflow.
