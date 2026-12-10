# TELLBREAK frontend

Independent React + Vite + Tailwind browser application. It renders server-authoritative state and communicates with the backend over HTTP for room/session operations and Socket.IO for live events.

## Structure

```text
frontend/
├── src/
│   ├── api/
│   │   ├── config.js       Validates VITE_API_URL and VITE_SOCKET_URL
│   │   ├── httpClient.js   Shared JSON/error-aware HTTP client
│   │   └── socket.js       Socket creation, reconnection, listener cleanup
│   ├── components/
│   │   └── LockTrack.jsx   Shared A–D open/sealed visualization
│   ├── pages/
│   │   ├── Home.jsx        Create/join entry screen
│   │   ├── Lobby.jsx       Room access, roster and readiness
│   │   ├── Game.jsx        Live game interface
│   │   └── HowToPlay.jsx   Player-facing rule guide
│   ├── main.jsx            App/session/event orchestration and match history
│   ├── lockState.js        Lock normalization and action-selection helpers
│   └── style.css           Responsive design system
├── test/                   API configuration, HTTP client, and lock-state tests
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js          Local `/api`, `/health`, and Socket.IO proxies
├── tailwind.config.js
├── postcss.config.js
└── .env.example
```

## HTTP and Socket.IO

HTTP requests use `apiRequest()` and the configured `VITE_API_URL`. The client uses HTTP for health, room create/join, permitted room/state retrieval, readiness, host start, and reconnect-state restoration. The authenticated session token is sent in a Bearer header. The server returns only public room state or the requesting player's filtered game view.

Socket.IO uses `VITE_SOCKET_URL` and `/socket.io` for `room:*`, `game:*`, `chat:*`, and `mole:*` live events. Reconnection is enabled and listeners are cleaned up when the app unmounts. Active-match private data is consumed only from the server's owner-specific briefing event.

### URL settings

- Local: leave `VITE_API_URL` and `VITE_SOCKET_URL` blank to use Vite's same-origin proxies; set `VITE_DEV_BACKEND_URL` if the backend uses a non-default port.
- Production: set both `VITE_API_URL` and `VITE_SOCKET_URL` to the Render HTTPS origin. The config rejects missing or non-HTTPS production URLs.
- All `VITE_*` values are public browser configuration. Never put database credentials or other secrets in them.

## Commands (run from `frontend/`)

```bash
npm install
npm run dev
npm test
npm run build
npm run preview
```

Vercel should use `frontend/` as its root directory, `npm ci` for installation, `npm run build` for its build command, and `dist` as output. See the repository's `DEPLOYMENT.md`.
