# TELLBREAK local development

Run the backend and frontend as independent applications from their own directories. No root-level npm commands or package manager are required.

## Requirements and environment files

- Node.js 20.6 or newer and npm
- Optional PostgreSQL; the app runs without it, but active games remain in memory either way

Copy the checked-in templates:

```bash
cd backend && cp .env.example .env
cd ../frontend && cp .env.example .env
```

Backend variables are loaded from `backend/.env`. The frontend uses Vite's `loadEnv()` for its proxy setting. Keep real credentials only in the backend's local `.env` or the hosting provider. Do not commit `.env`; `VITE_*` is public and must never contain credentials.

## Install and run

Terminal 1:

```bash
cd backend
npm install
npm run dev
```

Terminal 2:

```bash
cd frontend
npm install
npm run dev
```

The frontend is at `http://localhost:5173`. Backend health is `http://localhost:3000/health`. The Vite proxy forwards `/api` HTTP calls and `/socket.io` (including WebSocket upgrades) to `VITE_DEV_BACKEND_URL`, which defaults to `http://127.0.0.1:3000`.

## Independent checks

```bash
cd backend && npm test
```

```bash
cd frontend && npm test && npm run build
```

Run `npm audit` from each application directory if auditing dependencies.

## Manual smoke test

1. Open the Vite page in two separate browser sessions.
2. Create a room in one session and join from the other. These room operations use the HTTP API; lobby/game events use Socket.IO.
3. Ready both seats and start a cooperative match.
4. Confirm each player receives only their own hand/clue and public clues are shared.
5. Test chat and attempts/passes; test the How to Play page from both landing and lobby.
6. Use four or more human clients for Mole, Jam, and accusation behavior.
7. Refresh a client during an active match and reconnect within 60 seconds; it should regain only its own state.
8. Check completed history and rematch behavior.

Automated tests cover game rules, number distribution, privacy boundaries, REST room flow, and real Socket.IO communications. They do not replace live production smoke tests.
