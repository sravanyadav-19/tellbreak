import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as clientIO } from 'socket.io-client';
import { RoomManager } from '../roomManager.js';
import { registerSocketHandlers } from '../socketHandlers.js';
import { registerApiRoutes } from '../apiRoutes.js';
import { corsMiddleware } from '../corsPolicy.js';

function waitEvent(socket, event, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`Timed out waiting for ${event}`)); }, timeout);
    const handler = data => { clearTimeout(timer); resolve(data); };
    socket.once(event, handler);
  });
}
function seeded(seed = 11) { let x = seed >>> 0; return () => { x = (1664525 * x + 1013904223) >>> 0; return x / 4294967296; }; }

 test('REST API creates and joins rooms, starts a live match, and only returns owner-filtered state', { timeout: 20000 }, async t => {
  const app = express(); app.use(express.json({ limit: '32kb' })); app.use(corsMiddleware(new Set(['https://frontend.example.test'])));
  const http = createServer(app); const io = new Server(http, { cors: { origin: true } });
  const manager = new RoomManager({ random: seeded() });
  const socketServices = registerSocketHandlers(io, manager);
  registerApiRoutes(app, manager, socketServices);
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${http.address().port}`;
  const a = clientIO(base, { transports: ['websocket'], reconnection: false });
  const b = clientIO(base, { transports: ['websocket'], reconnection: false });
  t.after(async () => {
    socketServices.shutdown(); a.close(); b.close();
    await new Promise(resolve => io.close(resolve));
  });
  await Promise.all([waitEvent(a, 'connect'), waitEvent(b, 'connect')]);
  const health = await fetch(`${base}/health`, { headers: { origin: 'https://frontend.example.test' } });
  assert.equal(health.status, 200); assert.equal(health.headers.get('access-control-allow-origin'), 'https://frontend.example.test'); assert.equal((await health.json()).status, 'ok');
  const blockedOrigin = await fetch(`${base}/health`, { headers: { origin: 'https://not-approved.example.test' } });
  assert.equal(blockedOrigin.status, 403);

  const createdResponse = await fetch(`${base}/api/rooms`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Alpha' }) });
  assert.equal(createdResponse.status, 201); const created = await createdResponse.json();
  const alphaSession = created.session;
  const alphaAttached = waitEvent(a, 'room:session'); a.emit('room:join', { code: alphaSession.code, name: alphaSession.name, sessionToken: alphaSession.token });
  assert.equal((await alphaAttached).playerId, alphaSession.playerId);

  const joinedResponse = await fetch(`${base}/api/rooms/${alphaSession.code}/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Bravo' }) });
  assert.equal(joinedResponse.status, 200); const joined = await joinedResponse.json(); const bravoSession = joined.session;
  const bravoAttached = waitEvent(b, 'room:session'); b.emit('room:join', { code: bravoSession.code, name: bravoSession.name, sessionToken: bravoSession.token });
  assert.equal((await bravoAttached).playerId, bravoSession.playerId);

  const unauthenticated = await fetch(`${base}/api/rooms/${alphaSession.code}/state`);
  assert.equal(unauthenticated.status, 401);
  const roomGet = await fetch(`${base}/api/rooms/${alphaSession.code}`, { headers: { authorization: `Bearer ${alphaSession.token}` } });
  assert.equal(roomGet.status, 200); assert.equal((await roomGet.json()).room.players.length, 2);

  for (const session of [alphaSession, bravoSession]) {
    const readyResponse = await fetch(`${base}/api/rooms/${session.code}/ready`, { method: 'POST', headers: { authorization: `Bearer ${session.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ready: true }) });
    assert.equal(readyResponse.status, 200);
  }
  const aBriefing = waitEvent(a, 'game:briefing'); const bBriefing = waitEvent(b, 'game:briefing');
  const startedResponse = await fetch(`${base}/api/rooms/${alphaSession.code}/start`, { method: 'POST', headers: { authorization: `Bearer ${alphaSession.token}`, 'content-type': 'application/json' }, body: '{}' });
  assert.equal(startedResponse.status, 200);
  const [aGame, bGame] = await Promise.all([aBriefing, bBriefing]);
  assert.equal(aGame.you.id, alphaSession.playerId); assert.equal(bGame.you.id, bravoSession.playerId);
  assert.equal(aGame.solution, undefined); assert.equal(bGame.solution, undefined);
  assert.equal(JSON.stringify(aGame).includes(bGame.you.privateClue.text), false);

  const stateResponse = await fetch(`${base}/api/rooms/${alphaSession.code}/state`, { headers: { authorization: `Bearer ${alphaSession.token}` } });
  const ownerState = await stateResponse.json();
  assert.equal(ownerState.game.you.id, alphaSession.playerId); assert.equal(ownerState.history, null);
  assert.equal(ownerState.game.solution, undefined);
  const guestStateResponse = await fetch(`${base}/api/rooms/${bravoSession.code}/state`, { headers: { authorization: `Bearer ${bravoSession.token}` } });
  const guestState = await guestStateResponse.json();
  assert.equal(guestState.game.you.id, bravoSession.playerId);
  assert.equal(JSON.stringify(ownerState).includes(guestState.game.you.privateClue.text), false);
});
