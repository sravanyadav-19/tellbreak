import { randomUUID } from 'node:crypto';
import { secureRandom } from './securityUtils.js';
import { GAME, isMoleMode } from './constants.js';
import { PlayerManager } from './playerManager.js';
import { GameEngine } from './gameEngine.js';

export class RoomManager {
  constructor({ now = () => Date.now(), random = secureRandom } = {}) { this.rooms = new Map(); this.players = new PlayerManager(); this.now = now; this.random = random; }
  create(socketId, name, { bots = 0, tutorial = false } = {}) {
    if (!Number.isInteger(bots) || bots < 0 || bots > 2) throw new Error('Bots must be between 0 and 2');
    if (tutorial && bots === 0) throw new Error('Tutorial mode requires a helper bot');
    const player = this.players.create(socketId, name); player.sessionToken = randomUUID();
    const code = this.makeCode();
    const room = { code, hostId: player.id, players: [player.id], game: null, createdAt: this.now(), history: [], phaseTimers: {}, disconnectTimers: new Map(), tutorial: Boolean(tutorial || bots) };
    this.rooms.set(code, room); player.roomCode = code;
    if (bots) {
      for (let i = 1; i <= bots; i++) {
        const bot = this.players.create(null, `Helper Bot ${i}`, { bot: true }); bot.roomCode = code; room.players.push(bot.id);
      }
    }
    return { room, player };
  }
  join(socketId, code, name, sessionToken = null) {
    const room = this.getRoom(code);
    if (sessionToken) {
      const seat = [...this.players.players.values()].find(p => p.sessionToken === sessionToken && p.roomCode === room.code);
      if (!seat || seat.connected || (seat.reconnectUntil && seat.reconnectUntil < this.now())) throw new Error('Session cannot be resumed');
      seat.socketId = socketId; seat.connected = Boolean(socketId); seat.sessionPending = !socketId;
      if (socketId) { seat.reconnectUntil = null; clearTimeout(room.disconnectTimers.get(seat.id)); room.disconnectTimers.delete(seat.id); }
      return { room, player: seat, resumed: true };
    }
    if (room.game?.finishedAt) throw new Error('This match has ended; only the original room members can rematch');
    if (room.game && !room.game.finishedAt) throw new Error('Match already started');
    if (room.players.some(id => this.players.get(id)?.bot) && room.players.length + 1 >= 4) throw new Error('Crew bots are available only in 2–3 player cooperative rooms');
    if (room.players.length >= GAME.MAX_PLAYERS) throw new Error('Room is full');
    const player = this.players.create(socketId, name); player.roomCode = room.code; player.sessionToken = randomUUID();
    room.players.push(player.id); return { room, player, resumed: false };
  }
  leave(playerId) {
    const player = this.players.get(playerId); if (!player) return null;
    const room = this.rooms.get(player.roomCode); if (!room) { this.players.remove(playerId); return null; }
    if (room.game && !room.game.finishedAt) throw new Error('Cannot leave an active match; disconnect instead');
    room.players = room.players.filter(id => id !== playerId); this.players.remove(playerId);
    if (room.hostId === playerId) room.hostId = room.players[0] ?? null;
    if (!room.players.length) this.rooms.delete(room.code);
    return room;
  }
  markSessionPending(playerId) {
    const player = this.players.get(playerId); if (!player || player.connected) throw new Error('Invalid pending session');
    const room = this.rooms.get(player.roomCode); if (!room) throw new Error('Room not found');
    player.sessionPending = true; player.socketId = null; player.connected = false; player.reconnectUntil = this.now() + GAME.RECONNECT_SECONDS * 1000;
    clearTimeout(room.disconnectTimers.get(playerId));
    const timeout = setTimeout(() => this.expireSeat(playerId), GAME.RECONNECT_SECONDS * 1000);
    timeout.unref?.(); room.disconnectTimers.set(playerId, timeout);
    return player;
  }
  setReady(playerId, ready) { const p = this.players.get(playerId); if (!p || typeof ready !== 'boolean') throw new Error('Invalid readiness'); p.ready = ready; return this.getRoom(p.roomCode); }
  resetReadyForRematch(room) {
    if (!room?.game?.finishedAt) throw new Error('A rematch can only be prepared after the match ends');
    for (const id of room.players) { const player = this.players.get(id); if (player) player.ready = Boolean(player.bot); }
    return room;
  }
  start(playerId) {
    const p = this.players.get(playerId); const room = p && this.rooms.get(p.roomCode);
    if (!room || room.hostId !== playerId) throw new Error('Only the host can start');
    if (room.game && !room.game.finishedAt) throw new Error('A match is already active');
    if (room.players.length < GAME.MIN_PLAYERS || room.players.length > GAME.MAX_PLAYERS) throw new Error('Room needs 2–6 players');
    if (room.players.some(id => !this.players.get(id)?.ready)) throw new Error('Every player must be ready');
    if (room.players.some(id => { const player = this.players.get(id); return player && !player.bot && !player.connected; })) throw new Error('Every human player must be connected');
    if (room.players.some(id => this.players.get(id)?.bot) && isMoleMode(room.players.length)) throw new Error('Mole mode requires all seats to be human');
    const moleId = isMoleMode(room.players.length) ? room.players[Math.floor(this.random() * room.players.length)] : null;
    const names = Object.fromEntries(room.players.map(id => [id, this.players.get(id).name]));
    room.game = new GameEngine({ playerIds: room.players, names, moleId, random: this.random, now: this.now, easyPuzzle: room.tutorial });
    room.historySaved = false;
    return room;
  }
  disconnect(socketId) {
    const p = this.players.disconnect(socketId, this.now()); if (!p) return null;
    const room = this.rooms.get(p.roomCode); if (!room) return { player: p, room: null };
    const timeout = setTimeout(() => this.expireSeat(p.id), GAME.RECONNECT_SECONDS * 1000); timeout.unref?.();
    room.disconnectTimers.set(p.id, timeout);
    return { player: p, room };
  }
  expireSeat(playerId) {
    const player = this.players.get(playerId); if (!player) return;
    const room = this.rooms.get(player.roomCode); if (!room) return;
    room.disconnectTimers.delete(playerId);
    if (!room.game || room.game.finishedAt) {
      room.players = room.players.filter(id => id !== playerId);
      if (room.hostId === playerId) room.hostId = room.players[0] ?? null;
      this.players.remove(playerId);
      if (!room.players.length) this.rooms.delete(room.code);
    } else {
      // Active-match policy: retain the abandoned seat through match end; its missing turns pass.
      // Do not reveal or transfer its role, hand, clues, or session token.
      player.connected = false; player.socketId = null; player.sessionPending = false;
    }
    this.onSeatExpired?.(room);
  }
  getRoom(code) { const room = this.rooms.get(String(code ?? '').toUpperCase()); if (!room) throw new Error('Room not found'); return room; }
  getForPlayer(playerId) { const p = this.players.get(playerId); if (!p) throw new Error('Unknown player'); return this.getRoom(p.roomCode); }
  publicRoom(room) {
    return { code: room.code, hostId: room.hostId, started: Boolean(room.game && !room.game.finishedAt), players: room.players.map(id => { const p = this.players.get(id); return { id, name: p?.name ?? 'Player', ready: Boolean(p?.ready), connected: Boolean(p?.connected), bot: Boolean(p?.bot) }; }) };
  }
  makeCode() { const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code; do { code = Array.from({ length: 5 }, () => alphabet[Math.floor(this.random() * alphabet.length)]).join(''); } while (this.rooms.has(code)); return code; }
}
