# TELLBREAK development guide

TELLBREAK is two independent Node applications: an authoritative Express/Socket.IO backend in `backend/` and a React/Vite frontend in `frontend/`. Install and run tools inside the app directory you are working on; there is no root package manager or root npm command.

## Prerequisites

- Node.js 20.6 or newer
- npm
- Optional PostgreSQL for room metadata and completed-history records. Live game state remains in memory.

## Environment setup

Copy the examples into their app folders:

```bash
cd backend && cp .env.example .env
cd ../frontend && cp .env.example .env
```

The backend loads `backend/.env` using Node's built-in env-file support. The frontend reads Vite variables from `frontend/.env`. Never commit the real `.env` files. `VITE_*` values are public browser configuration; do not put secrets in them.

## Install and run the backend

```bash
cd backend
npm install
npm run dev
```

The backend listens on `PORT` (default `3000`) and binds to `0.0.0.0`. Health check: `http://localhost:3000/health`.

## Install and run the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` and `/socket.io` to the backend configured by `VITE_DEV_BACKEND_URL`. The browser uses same-origin URLs in the default local setup.

## Tests and build

Run each app's checks in its own directory:

```bash
cd backend
npm test
```

```bash
cd frontend
npm test
npm run build
```

## Data and privacy notes

The backend is authoritative for room membership, roles, number hands, clues, actions, timers, alarms, and results. Active game/room state is stored in process memory. PostgreSQL is optional and stores room/seat metadata plus completed histories; it does not restore active matches after a restart. See `DEPLOYMENT.md` for Vercel and Render setup, and `LOCAL_DEV.md` for the local two-terminal workflow.
