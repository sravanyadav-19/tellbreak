import express from 'express';
import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { RoomManager } from './roomManager.js';
import { registerSocketHandlers } from './socketHandlers.js';
import { registerApiRoutes } from './apiRoutes.js';
import { corsMiddleware, isOriginAllowed } from './corsPolicy.js';
import { PgStore } from './persistence.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

const production = process.env.NODE_ENV === 'production';
const configuredOrigins = [process.env.ALLOWED_ORIGIN, process.env.FRONTEND_URL]
  .filter(Boolean).flatMap(value => value.split(',')).map(value => value.trim()).filter(Boolean);
if (production && configuredOrigins.length === 0) throw new Error('Set ALLOWED_ORIGIN or FRONTEND_URL explicitly in production.');
const allowedOrigins = new Set([
  ...configuredOrigins,
  ...(!production ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : [])
]);

app.use(corsMiddleware(allowedOrigins));

const server = createServer(app);
const io = new SocketServer(server, {
  path: '/socket.io',
  cors: { origin: (origin, callback) => callback(null, isOriginAllowed(origin, allowedOrigins)), methods: ['GET', 'POST'], credentials: false },
  allowRequest: (request, callback) => callback(null, isOriginAllowed(request.headers.origin, allowedOrigins)),
  maxHttpBufferSize: 1e5,
  serveClient: true
});
const manager = new RoomManager();
let store = null;
let pool = null;
if (process.env.DATABASE_URL) {
  try {
    const { Pool } = await import('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false }, max: 8 });
    pool.on('error', () => log('error', 'postgresql_pool_error'));
    store = new PgStore(pool);
    await store.init();
    log('info', 'postgresql_persistence_enabled');
  } catch {
    log('error', 'postgresql_initialization_failed');
    process.exit(1);
  }
} else {
  log('warn', 'database_url_unset_in_memory_mode');
}
const socketServices = registerSocketHandlers(io, manager, store);
registerApiRoutes(app, manager, socketServices);
app.use((_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Route not found.' } }));
app.use((error, _req, res, _next) => {
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'invalid_json', message: 'Request body must be valid JSON.' } });
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: { code: 'payload_too_large', message: 'Request body is too large.' } });
  log('error', 'http_request_failed');
  res.status(500).json({ error: { code: 'internal_error', message: 'The request could not be completed.' } });
});

const port = Number(process.env.PORT || 3000);
server.on('error', () => { log('error', 'http_server_error'); shutdown('server_error', 1); });
server.listen(port, '0.0.0.0', () => log('info', 'server_listening', { host: '0.0.0.0', port }));

let shutdownPromise;
function shutdown(reason, exitCode = 0) {
  if (shutdownPromise) return shutdownPromise;
  shutdownPromise = (async () => {
    log(exitCode ? 'error' : 'info', 'server_shutdown', { reason });
    socketServices.shutdown();
    await new Promise(resolve => io.close(resolve));
    if (pool) await pool.end().catch(() => log('error', 'database_shutdown_failed'));
    process.exitCode = exitCode;
  })();
  return shutdownPromise;
}
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('unhandledRejection', () => shutdown('unhandled_rejection', 1));
process.once('uncaughtException', () => shutdown('uncaught_exception', 1));

function log(level, event, fields = {}) {
  const entry = JSON.stringify({ timestamp: new Date().toISOString(), level, event, ...fields });
  (level === 'error' ? console.error : console.log)(entry);
}
