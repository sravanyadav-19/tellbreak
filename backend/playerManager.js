import { randomUUID } from 'node:crypto';

export class PlayerManager {
  constructor() { this.players = new Map(); }
  create(socketId, name, { bot = false } = {}) {
    const id = randomUUID();
    const player = { id, socketId, sessionToken: randomUUID(), name: cleanName(name), connected: Boolean(socketId) && !bot, ready: Boolean(bot), roomCode: null, bot, reconnectUntil: null, sessionPending: !socketId && !bot };
    this.players.set(id, player); return player;
  }
  getBySocket(socketId) { return [...this.players.values()].find(p => p.socketId === socketId && p.connected) ?? null; }
  get(id) { return this.players.get(id) ?? null; }
  bindSocket(playerId, socketId) { const p = this.get(playerId); if (!p) throw new Error('Unknown player'); p.socketId = socketId; p.connected = true; p.sessionPending = false; p.reconnectUntil = null; return p; }
  disconnect(socketId, now = Date.now()) { const p = this.getBySocket(socketId); if (!p) return null; p.connected = false; p.socketId = null; p.sessionPending = false; p.reconnectUntil = now + 60_000; return p; }
  remove(id) { this.players.delete(id); }
}
export function cleanName(value) {
  if (typeof value !== 'string') throw new Error('Name must be text');
  const name = value.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 20);
  if (name.length < 1) throw new Error('Name is required');
  return name;
}
