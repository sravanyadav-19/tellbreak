/** REST routes used by the browser for health, room lifecycle and owner-filtered state. */
export function registerApiRoutes(app, manager, services) {
  const requestTimes = new Map();
  function limit(req, bucket, max = 20, windowMs = 10_000) {
    const key = `${req.ip || req.socket.remoteAddress}:${bucket}`;
    const now = Date.now();
    const recent = (requestTimes.get(key) || []).filter(time => now - time < windowMs);
    if (requestTimes.size > 1000) for (const [oldKey, times] of requestTimes) if (times.every(time => now - time >= windowMs)) requestTimes.delete(oldKey);
    if (recent.length >= max) throw httpError(429, 'rate_limited', 'Please wait a moment before trying again.');
    recent.push(now); requestTimes.set(key, recent);
  }
  function route(fn) {
    return async (req, res) => {
      try { await fn(req, res); }
      catch (error) {
        const status = error.status || statusFor(error);
        res.status(status).json({ error: { code: error.code || codeFor(status), message: status >= 500 ? 'The request could not be completed.' : error.message } });
      }
    };
  }
  function sessionToken(req) {
    const match = /^Bearer\s+([\w-]{20,128})$/i.exec(req.get('authorization') || '');
    if (!match) throw httpError(401, 'unauthorized', 'A valid player session is required.');
    return match[1];
  }
  function getPlayer(req, roomCode = req.params.code) {
    const token = sessionToken(req);
    const room = manager.getRoom(roomCode);
    const player = [...manager.players.players.values()].find(p => p.sessionToken === token && p.roomCode === room.code);
    if (!player) throw httpError(401, 'invalid_session', 'This player session is invalid or has expired.');
    if (!player.connected && player.reconnectUntil && player.reconnectUntil < Date.now()) {
      throw httpError(401, 'expired_session', 'This player session has expired.');
    }
    return { player, room };
  }
  function validateBody(req, fields) {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !fields.includes(key))) {
      throw httpError(400, 'invalid_payload', 'The request body is invalid.');
    }
    return body;
  }

  app.get('/health', (_req, res) => res.status(200).json({ status: 'ok', service: 'tellbreak-backend', timestamp: new Date().toISOString() }));

  app.post('/api/rooms', route(async (req, res) => {
    limit(req, 'create-room', 8);
    const body = validateBody(req, ['name', 'bots', 'tutorial']);
    const { room, player } = manager.create(null, body.name, { bots: body.bots ?? 0, tutorial: body.tutorial ?? false });
    manager.markSessionPending(player.id);
    services.persistRoom(room);
    res.status(201).json({
      session: { token: player.sessionToken, playerId: player.id, code: room.code, name: player.name },
      room: manager.publicRoom(room)
    });
  }));

  app.post('/api/rooms/:code/join', route(async (req, res) => {
    limit(req, 'join-room', 15);
    const body = validateBody(req, ['name', 'sessionToken']);
    const result = manager.join(null, req.params.code, body.name, body.sessionToken ?? null);
    manager.markSessionPending(result.player.id);
    services.persistRoom(result.room);
    res.status(200).json({
      session: { token: result.player.sessionToken, playerId: result.player.id, code: result.room.code, name: result.player.name },
      room: manager.publicRoom(result.room),
      resumed: Boolean(result.resumed)
    });
  }));

  app.get('/api/rooms/:code', route(async (req, res) => {
    const { room } = getPlayer(req);
    res.json({ room: manager.publicRoom(room) });
  }));

  app.get('/api/rooms/:code/state', route(async (req, res) => {
    const { player, room } = getPlayer(req);
    const finished = Boolean(room.game?.finishedAt);
    res.json({
      room: manager.publicRoom(room),
      game: room.game && !finished ? room.game.stateFor(player.id) : null,
      history: finished ? room.game.finalHistory() : null
    });
  }));

  app.post('/api/rooms/:code/ready', route(async (req, res) => {
    const { player } = getPlayer(req);
    const body = validateBody(req, ['ready']);
    const room = services.readyForPlayer(player.id, body.ready);
    res.json({ room: manager.publicRoom(room) });
  }));

  app.post('/api/rooms/:code/start', route(async (req, res) => {
    const { player } = getPlayer(req);
    validateBody(req, []);
    const room = services.startForPlayer(player.id);
    res.json({ room: manager.publicRoom(room), started: true });
  }));

  return { requestTimes };
}

function httpError(status, code, message) { return Object.assign(new Error(message), { status, code }); }
function statusFor(error) {
  if (/room not found/i.test(error.message)) return 404;
  if (/session cannot|unknown player|invalid session/i.test(error.message)) return 401;
  if (/only the host/i.test(error.message)) return 403;
  if (/full|already started|already active|every player must be ready|needs 2–6/i.test(error.message)) return 409;
  if (/rate limit/i.test(error.message)) return 429;
  if (/unexpected|invalid|must be|requires|cannot|not a player|already open/i.test(error.message)) return 400;
  return 500;
}
function codeFor(status) {
  return ({ 400: 'bad_request', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 429: 'rate_limited' })[status] || 'internal_error';
}
