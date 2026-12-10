import { GAME } from './constants.js';
import { TimerManager } from './timerManager.js';
import { tutorialGuide } from './botManager.js';

export function registerSocketHandlers(io, manager, store = null) {
  const limits = new Map();
  const timers = new Map();
  const tick = new Map();
  const countdowns = new Map();
  const timerFor = room => {
    if (!timers.has(room.code)) timers.set(room.code, new TimerManager(() => onTimer(room)));
    return timers.get(room.code);
  };
  function rate(socket, key, max = 12, windowMs = 5000) {
    const k = `${socket.id}:${key}`, now = Date.now(); const rows = (limits.get(k) ?? []).filter(t => now - t < windowMs);
    if (rows.length >= max) throw new Error('Rate limit exceeded'); rows.push(now); limits.set(k, rows);
  }
  function requirePlayer(socket) { const p = manager.players.get(socket.data.playerId); if (!p || p.socketId !== socket.id) throw new Error('Join a room first'); return p; }
  function emitRoom(room, event, payload) { io.to(room.code).emit(event, payload); }
  function emitPrivate(playerId, event, payload) { const p = manager.players.get(playerId); if (p?.connected && p.socketId) io.to(p.socketId).emit(event, payload); }
  function broadcastRoom(room) { emitRoom(room, 'room:updated', manager.publicRoom(room)); }
  manager.onSeatExpired = room => { broadcastRoom(room); persistRoom(room); };
  function persistRoom(room) { if (store) store.saveRoom(room, manager).catch(() => console.error(JSON.stringify({ level: 'error', event: 'room_persistence_failed' }))); }
  function startCountdown(room, phase) {
    clearInterval(countdowns.get(room.code));
    const timer = timerFor(room);
    const interval = setInterval(() => {
      const secondsRemaining = timer.remaining();
      emitRoom(room, 'game:timerUpdated', { phase, secondsRemaining });
      if (secondsRemaining <= 0) { clearInterval(interval); countdowns.delete(room.code); }
    }, 1000);
    interval.unref?.(); countdowns.set(room.code, interval);
  }
  function stopCountdown(room) { clearInterval(countdowns.get(room.code)); countdowns.delete(room.code); }
  function sendBriefings(room, event = 'game:briefing') {
    for (const id of room.players) emitPrivate(id, event, { ...room.game.stateFor(id), phase: room.game.phase });
  }
  function publishVoteResult(room, result) {
    emitRoom(room, 'mole:accusationResult', { accusedId: result.accusedId, passed: result.passed, correct: result.correct, alarm: result.alarm });
    if (result.alarmAdded) emitRoom(room, 'game:alarmUpdated', { alarm: result.alarm, delta: 1 });
    if (result.ended) { publishEnd(room, result.ended); return true; }
    return false;
  }
  function readyForPlayer(playerId, ready) {
    const room = manager.setReady(playerId, ready); broadcastRoom(room); persistRoom(room); return room;
  }
  function startForPlayer(playerId) {
    const room = manager.start(playerId);
    const started = room.game.start();
    emitRoom(room, 'game:started', { playerCount: room.players.length, moleMode: room.game.puzzle && Boolean(room.game.mole) });
    for (const id of room.players) emitPrivate(id, 'game:briefing', { ...room.game.stateFor(id), briefing: started.briefing[id] });
    emitRoom(room, 'game:phaseChanged', { phase: 'Briefing', round: 1 });
    startTalk(room); broadcastRoom(room); persistRoom(room);
    return room;
  }
  function startTalk(room) {
    const phase = room.game.beginTalk(); emitRoom(room, 'game:phaseChanged', { phase: phase.phase, round: room.game.round });
    room.game.talkDeadline = Date.now() + phase.seconds * 1000; timerFor(room).start(phase.seconds);
    emitRoom(room, 'game:timerUpdated', { phase: phase.phase, secondsRemaining: phase.seconds }); startCountdown(room, phase.phase);
    if (room.tutorial && room.game.round === 1) {
      const botId = room.players.find(id => manager.players.get(id)?.bot);
      if (botId) { const message = room.game.addChat(botId, tutorialGuide(1)); emitRoom(room, 'chat:message', message); }
    }
    scheduleBotActions(room);
  }
  function beginChoice(room) {
    if (!room.game || room.game.finishedAt) return;
    const voteResult = room.game.closeAccusation();
    if (voteResult && publishVoteResult(room, voteResult)) return;
    const phase = room.game.talkExpired(); if (!phase) return;
    timerFor(room).start(phase.seconds);
    emitRoom(room, 'game:phaseChanged', { phase: phase.phase, round: room.game.round });
    emitRoom(room, 'game:timerUpdated', { phase: phase.phase, secondsRemaining: phase.seconds }); startCountdown(room, phase.phase);
    scheduleBotActions(room);
  }
  function onTimer(room) {
    if (!room.game || room.game.finishedAt) return;
    if (room.game.phase === 'Talk Phase') beginChoice(room);
    else if (room.game.phase === 'Secret Choice') publishReveal(room, room.game.expireChoice());
  }
  function publishReveal(room, resolution) {
    if (!resolution) return;
    timerFor(room).stop(); stopCountdown(room);
    emitRoom(room, 'game:phaseChanged', { phase: 'Simultaneous Reveal', round: room.game.round });
    emitRoom(room, 'game:roundResult', resolution.result);
    emitRoom(room, 'game:alarmUpdated', { alarm: room.game.alarm, delta: resolution.result.errors });
    if (resolution.terminal) publishEnd(room, resolution.terminal);
    else {
      emitRoom(room, 'game:phaseChanged', { phase: 'Result', round: room.game.round });
      clearTimeout(tick.get(room.code));
      tick.set(room.code, setTimeout(() => {
        if (!room.game || room.game.finishedAt) return;
        const next = room.game.nextRound();
        if (next?.winner) { publishEnd(room, next); return; }
        sendBriefings(room);
        emitRoom(room, 'game:phaseChanged', { phase: 'Briefing', round: room.game.round });
        startTalk(room);
      }, 4500));
    }
  }
  function publishEnd(room, finalHistory) {
    timerFor(room).stop(); stopCountdown(room); clearTimeout(tick.get(room.code));
    const history = finalHistory ?? room.game.finalHistory();
    // A rematch is an explicit room-wide opt-in, never an automatic restart.
    manager.resetReadyForRematch(room);
    broadcastRoom(room);
    emitRoom(room, 'game:ended', { winner: room.game.winner, round: room.game.round, alarm: room.game.alarm });
    emitRoom(room, 'game:history', history);
    persistRoom(room);
    if (store && !room.historySaved) { room.historySaved = true; store.saveHistory(room.code, history).catch(() => console.error(JSON.stringify({ level: 'error', event: 'history_persistence_failed' }))); }
  }
  function scheduleBotActions(room) {
    // Bot manager hooks are intentionally isolated; only bot seats receive actions derived from their filtered view.
    const bots = room.players.filter(id => manager.players.get(id)?.bot);
    if (!bots.length || room.game.phase !== 'Secret Choice') return;
    import('./botManager.js').then(({ chooseBotAction }) => {
      for (const id of bots) {
        const view = room.game.stateFor(id);
        const action = chooseBotAction(view);
        setTimeout(() => { try { const result = room.game.submitAction(id, action); if (result?.result) publishReveal(room, result); } catch {} }, 700 + Math.random() * 1200);
      }
    });
  }
  io.on('connection', socket => {
    socket.on('room:create', wrap(socket, async data => {
      rate(socket, 'lobby', 5, 10000); validateObject(data, ['name', 'bots', 'tutorial']);
      if (socket.data.playerId) throw new Error('Leave your current room first');
      const bots = data.bots ?? 0; if (!Number.isInteger(bots) || bots < 0 || bots > 2) throw new Error('Bots must be between 0 and 2');
      if (data.tutorial !== undefined && typeof data.tutorial !== 'boolean') throw new Error('Invalid tutorial setting');
      const { room, player } = manager.create(socket.id, data.name, { bots, tutorial: data.tutorial }); socket.data.playerId = player.id; socket.join(room.code);
      socket.emit('room:session', { sessionToken: player.sessionToken, playerId: player.id, code: room.code, name: player.name }); socket.emit('room:updated', manager.publicRoom(room)); persistRoom(room);
    }));
    socket.on('room:join', wrap(socket, async data => {
      rate(socket, 'lobby', 8, 10000); validateObject(data, ['code', 'name', 'sessionToken']);
      if (socket.data.playerId) throw new Error('Leave your current room first');
      const { room, player, resumed } = manager.join(socket.id, data.code, data.name, data.sessionToken ?? null);
      socket.data.playerId = player.id; socket.join(room.code);
      socket.emit('room:session', { sessionToken: player.sessionToken, playerId: player.id, code: room.code, name: player.name });
      broadcastRoom(room); persistRoom(room);
      if (resumed && room.game && !room.game.finishedAt) {
        socket.emit('game:briefing', room.game.stateFor(player.id));
        if (['Talk Phase', 'Secret Choice'].includes(room.game.phase)) socket.emit('game:timerUpdated', { phase: room.game.phase, secondsRemaining: timerFor(room).remaining() });
      }
      if (room.game?.finishedAt) socket.emit('game:history', room.game.finalHistory());
    }));
    socket.on('room:leave', wrap(socket, async data => {
      validateObject(data, []);
      const p = requirePlayer(socket), room = manager.leave(p.id); socket.leave(room?.code ?? ''); socket.data.playerId = null;
      if (room) { broadcastRoom(room); persistRoom(room); }
    }));
    socket.on('room:ready', wrap(socket, async data => {
      rate(socket, 'gameplay', 10); validateObject(data, ['ready']);
      const p = requirePlayer(socket); readyForPlayer(p.id, data.ready);
    }));
    socket.on('game:start', wrap(socket, async data => {
      rate(socket, 'gameplay', 5); validateObject(data, []);
      const p = requirePlayer(socket); startForPlayer(p.id);
    }));
    socket.on('chat:send', wrap(socket, async data => {
      rate(socket, 'chat', 5, 10000); validateObject(data, ['text']);
      if (typeof data.text !== 'string') throw new Error('Message must be text');
      const text = data.text.replace(/[<>\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 300);
      if (!text) throw new Error('Message is empty');
      const p = requirePlayer(socket), room = manager.getForPlayer(p.id); const message = room.game?.addChat(p.id, text);
      if (!message) throw new Error('No active match'); emitRoom(room, 'chat:message', message);
    }));
    socket.on('game:submitAction', wrap(socket, async data => {
      rate(socket, 'gameplay', 8); validateObject(data, ['type', 'lock', 'number']);
      if ((data.type === 'pass' && Object.keys(data).length !== 1) || (data.type === 'attempt' && Object.keys(data).length !== 3)) throw new Error('Invalid action payload shape');
      const p = requirePlayer(socket), room = manager.getForPlayer(p.id); if (!room.game) throw new Error('No active match');
      const result = room.game.submitAction(p.id, data);
      if (result?.ignored) emitPrivate(p.id, 'game:actionSubmitted', { accepted: false, retryable: true, reason: result.reason, type: data.type, locks: room.game.lockStates() });
      else if (result?.result) publishReveal(room, result);
      else emitPrivate(p.id, 'game:actionSubmitted', { accepted: true, type: data.type });
    }));
    socket.on('mole:jam', wrap(socket, async data => {
      rate(socket, 'gameplay', 4); validateObject(data, []);
      const p = requirePlayer(socket), room = manager.getForPlayer(p.id), timer = timerFor(room);
      const result = room.game.jam(p.id, Date.now());
      timer.start(result.secondsRemaining);
      // Generic announcement only: actor identity is intentionally omitted.
      emitRoom(room, 'mole:jammed', { secondsRemaining: result.secondsRemaining }); emitRoom(room, 'game:timerUpdated', { phase: 'Talk Phase', secondsRemaining: result.secondsRemaining });
    }));
    socket.on('mole:accuse', wrap(socket, async data => {
      rate(socket, 'gameplay', 4); validateObject(data, ['playerId']);
      if (typeof data.playerId !== 'string') throw new Error('Invalid target');
      const p = requirePlayer(socket), room = manager.getForPlayer(p.id);
      const result = room.game.startAccusation(p.id, data.playerId);
      emitRoom(room, 'mole:accusationStarted', result);
    }));
    socket.on('mole:vote', wrap(socket, async data => {
      rate(socket, 'gameplay', 4); validateObject(data, ['voteMole']);
      const p = requirePlayer(socket), room = manager.getForPlayer(p.id); const result = room.game.castVote(p.id, data.voteMole);
      if (result) publishVoteResult(room, result);
      else emitPrivate(p.id, 'game:actionSubmitted', { accepted: true, type: 'vote' });
    }));
    socket.on('game:requestState', wrap(socket, async data => {
      rate(socket, 'gameplay', 20); validateObject(data, []);
      const p = requirePlayer(socket), room = manager.getForPlayer(p.id);
      socket.emit('room:updated', manager.publicRoom(room));
      if (room.game?.finishedAt) socket.emit('game:history', room.game.finalHistory());
      else if (room.game) {
        socket.emit('game:briefing', room.game.stateFor(p.id));
        if (['Talk Phase', 'Secret Choice'].includes(room.game.phase)) socket.emit('game:timerUpdated', { phase: room.game.phase, secondsRemaining: timerFor(room).remaining() });
      }
    }));
    socket.on('disconnect', () => {
      for (const key of limits.keys()) if (key.startsWith(`${socket.id}:`)) limits.delete(key);
      const disconnected = manager.disconnect(socket.id); if (disconnected?.room) { broadcastRoom(disconnected.room); persistRoom(disconnected.room); }
    });
  });
  function wrap(socket, fn) { return async data => { try { await fn(data ?? {}); } catch (error) { socket.emit('server:error', { message: error.message || 'Request rejected' }); } }; }
  function shutdown() {
    for (const timer of timers.values()) timer.stop();
    for (const timer of countdowns.values()) clearInterval(timer);
    for (const timer of tick.values()) clearTimeout(timer);
    countdowns.clear(); tick.clear();
  }
  return { timers, readyForPlayer, startForPlayer, persistRoom, shutdown };
}
function validateObject(data, allowed) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid payload');
  if (Object.keys(data).some(k => !allowed.includes(k))) throw new Error('Unexpected payload field');
}
