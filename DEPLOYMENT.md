# Deploy TELLBREAK: Vercel frontend + Render backend

The repository is a monorepo with two independent deployables. Vercel hosts the static React/Vite client from `frontend/`; Render runs the Express/Socket.IO server from `backend/`. The frontend uses HTTP for health, room creation/joining, readiness, starting, and owner-filtered state restoration, plus Socket.IO for live game events. No game rules or private data are sent through Vercel functions.

Official platform references: [Vercel monorepos](https://vercel.com/docs/monorepos), [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Render monorepo support](https://render.com/docs/monorepo-support), [Render web services](https://render.com/docs/web-services).

## 0. Prepare the repository

1. Commit and push the project to a Git provider supported by both platforms.
2. Confirm the repository has separate lockfiles:
   - `frontend/package-lock.json`
   - `backend/package-lock.json`
3. Decide on a stable production frontend origin, such as `https://tellbreak.example.com` or the assigned `https://<project>.vercel.app`. The backend must allow this exact origin through `ALLOWED_ORIGIN` or `FRONTEND_URL`.
4. Do not commit secrets or `.env` files. `VITE_API_URL` and `VITE_SOCKET_URL` are public; `DATABASE_URL` is secret.

## 1. Create PostgreSQL on Render (recommended)

1. In Render, create a PostgreSQL database in the same region as the backend service.
2. Copy the **Internal Database URL** for service-to-database traffic on Render's private network. Do not put this URL in the frontend.
3. The backend initializes the schema on startup using `backend/persistence.js` (same definitions are in `backend/schema.sql`). Tables are `rooms`, `room_seats`, and `match_history`.
4. If your selected Render database connection endpoint requires TLS, leave `PGSSL` unset. Only set `PGSSL=disable` for a trusted endpoint that does not support TLS.

The database is optional for a local run. It is strongly recommended for a hosted service because otherwise room/history records are only in process memory.

## 2. Deploy the backend to Render

1. In the Render Dashboard choose **New → Web Service**, connect the repository, and select the branch to deploy.
2. Set **Root Directory** to `backend`. Commands below are relative to that directory.
3. Choose the Node runtime.
4. Set commands:
   - **Build Command:** `npm ci`
   - **Start Command:** `npm start`
5. Add environment variables:
   - `NODE_ENV` = `production`
   - `ALLOWED_ORIGIN` = exact Vercel production origin, e.g. `https://tellbreak.example.com` (no trailing slash)
   - `FRONTEND_URL` = optional alternative/extra exact frontend origin (comma-separated if needed)
   - `DATABASE_URL` = Render PostgreSQL Internal Database URL
   - `PGSSL` = leave unset unless your database endpoint requires a specific setting
6. Create the service. Render supplies `PORT`; `server.js` listens on it and binds to `0.0.0.0`.
7. Wait for deployment to finish, then open `https://<render-service>.onrender.com/health`. Expected response:
   ```json
   {"status":"ok","service":"tellbreak-backend"}
   ```
8. Copy the backend **origin only**, for example `https://tellbreak-api.onrender.com`.

`ALLOWED_ORIGIN` accepts a comma-separated list of exact origins. Use the stable Vercel production/custom domain. If you want to use a Vercel preview URL, add that exact preview origin too and redeploy the backend; dynamically changing preview domains are not automatically wildcard-allowed.

## 3. Deploy the frontend to Vercel

1. In Vercel choose **Add New → Project**, import the same Git repository.
2. Set the Vercel project's **Root Directory** to `frontend`. The frontend builds from its own package manifest and lockfile.
3. Use these build settings:
   - **Framework preset:** Vite
   - **Install Command:** `npm ci`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add the environment variable:
   - `VITE_API_URL` = Render backend origin, e.g. `https://tellbreak-api.onrender.com`
   - `VITE_SOCKET_URL` = the same Render backend origin
   Set it for **Production** and for any **Preview** environment you intend to use. Do not add `/socket.io`; the client config already uses that path.
5. Deploy. Vite embeds `VITE_API_URL` and `VITE_SOCKET_URL` at build time, so changing it requires a new frontend deployment.
6. Open the Vercel URL and confirm it serves the landing page.

## 4. Configure both sides and redeploy

The frontend and backend must agree on origins:

- Vercel build variables `VITE_API_URL` and `VITE_SOCKET_URL` point to the Render HTTPS origin.
- Render `ALLOWED_ORIGIN` includes the Vercel site origin that serves the browser app.
- For a custom frontend domain, add that domain to Render's allowlist and use it in Vercel's domain settings.
- If you change either value, redeploy the affected service. A frontend origin mismatch usually appears as a failed Socket.IO handshake/CORS error.

Use `https://` URLs for both hosted services. Socket.IO negotiates secure WebSocket (`wss`) from the HTTPS page; do not hardcode `localhost` in production frontend code.

## 5. Verify the live deployment

1. Check Render `/health` returns JSON with `status: "ok"`.
2. Open the Vercel site in two separate browser sessions.
3. Create a room in one and join from the other through HTTP; ready both and start a 2-player cooperative match. Verify Socket.IO events update both browsers.
4. Confirm the Socket.IO connection remains active and each client sees only its own private hand/clue/role.
5. Test chat, a legal attempt/pass, and a rejected invalid action using the automated backend tests. For Mole behavior, test with four or more human clients.
6. Finish a match and confirm only after `game:ended` the client receives full `game:history`.
7. Inspect Render logs for startup, database, or CORS errors. Never log the full solution, session tokens, or private payloads.

## 6. Independent repository/deploy notes

Vercel and Render each deploy only their configured root directory, so both projects may connect to this same Git repository. Vercel's root is `frontend`; Render's root is `backend`. Each directory has its own package manifest and lockfile. The repository root has no npm package management. Ensure changes trigger the appropriate deployment. The services share no runtime filesystem; they communicate through the HTTPS API and configured Socket.IO origin/path.

## 7. Scaling and cost caveats

- This V1 server keeps active rooms in memory. Run one backend instance; do not scale Render to multiple instances without adding shared game state and a Socket.IO adapter.
- A process restart drops active games and reconnect sessions, even when PostgreSQL is enabled. PostgreSQL currently stores lobby/seat metadata and completed histories, not recoverable active games.
- Render free web services may spin down when idle, depending on the current plan. A wake-up request can delay the first connection; use an always-on service for reliable live multiplayer.
- Store database credentials only in Render's environment settings. Vercel needs the non-secret `VITE_API_URL` and `VITE_SOCKET_URL`.
