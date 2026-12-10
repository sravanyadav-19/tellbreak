import { GAME } from './constants.js';
import { dealNumbers, classifyNumbers } from './numberDistributor.js';
import { generatePuzzle, assertValidPuzzle } from './clueGenerator.js';
import { MoleManager } from './moleManager.js';
import { AccusationManager } from './accusationManager.js';

export class GameEngine {
  constructor({ playerIds, names = {}, moleId = null, random = Math.random, now = () => Date.now(), easyPuzzle = false }) {
    this.playerIds = [...playerIds]; this.names = names; this.now = now;
    this.puzzle = generatePuzzle({ playerIds: this.playerIds, moleId, random, easy: easyPuzzle });
    assertValidPuzzle(this.puzzle, { playerIds: this.playerIds, moleId, easy: easyPuzzle });
    this.solution = Object.freeze(this.puzzle.solution);
    const dealtNumbers = dealNumbers(this.playerIds, { moleId, solution: this.solution, random });
    this.distribution = classifyNumbers(this.playerIds, dealtNumbers, this.solution, { moleId });
    this.mole = moleId ? new MoleManager(moleId) : null;
    this.accusations = new AccusationManager(this.playerIds);
    this.phase = 'Briefing'; this.round = 1; this.alarm = 0; this.openLocks = new Set();
    this.actions = new Map(); this.actionDeadline = null; this.talkDeadline = null; this.chat = [];
    this.result = null; this.history = []; this.vote = null; this.finishedAt = null;
  }
  start() { return { phase: this.phase, briefing: this.privateBriefings(), public: this.publicState() }; }
  privateBriefings() {
    return Object.fromEntries(this.playerIds.map(id => [id, { role: this.roleFor(id), observer: Boolean(this.mole?.disabled && this.mole.isMole(id)), numbers: [...this.distribution.hands[id]], privateClue: structuredClone(this.puzzle.privateByPlayer[id]) }]));
  }
  roleFor(id) { return this.mole?.isMole(id) ? 'Mole' : 'Crew'; }
  beginTalk() { this.assertPhase('Briefing'); this.phase = 'Talk Phase'; this.talkDeadline = this.now() + GAME.TALK_SECONDS * 1000; return { phase: this.phase, seconds: GAME.TALK_SECONDS }; }
  talkExpired() { if (this.phase !== 'Talk Phase') return null; return this.beginChoice(); }
  beginChoice() {
    this.phase = 'Secret Choice'; this.actions.clear(); this.actionDeadline = this.now() + GAME.TALK_SECONDS * 1000;
    return { phase: this.phase, seconds: GAME.TALK_SECONDS };
  }
  jam(actorId, now = this.now()) {
    if (!this.mole) throw new Error('No Mole in this game');
    if (now >= (this.talkDeadline ?? 0)) throw new Error('Talk timer has expired');
    const remaining = Math.max(0, Math.ceil(((this.talkDeadline ?? now) - now) / 1000));
    const newRemaining = this.mole.jam(actorId, this.phase, remaining);
    this.talkDeadline = now + newRemaining * 1000;
    return { secondsRemaining: newRemaining };
  }
  startAccusation(actorId, accusedId) {
    if (!this.mole) throw new Error('Accusations are only available in Mole mode');
    if (this.phase !== 'Talk Phase') throw new Error('Accusations are only open during Talk Phase');
    if (this.now() >= (this.talkDeadline ?? 0)) throw new Error('Talk timer has expired');
    this.vote = this.accusations.start(actorId, accusedId);
    return { accusedId, eligibleVoters: this.playerIds.filter(id => id !== accusedId) };
  }
  castVote(voterId, voteMole) {
    if (this.phase !== 'Talk Phase' || this.now() >= (this.talkDeadline ?? 0)) throw new Error('Votes are only accepted during Talk Phase');
    const outcome = this.accusations.vote(voterId, voteMole);
    return outcome ? this.resolveVote(outcome) : null;
  }
  closeAccusation() {
    const outcome = this.accusations.close();
    return outcome ? this.resolveVote(outcome) : null;
  }
  resolveVote(outcome) {
    const correct = outcome.passed && this.mole?.isMole(outcome.accusedId) === true;
    let alarmAdded = 0;
    if (correct) this.mole.disable();
    else { this.alarm += 1; alarmAdded = 1; }
    this.vote = null;
    const ended = this.checkTerminal('accusation');
    return { accusedId: outcome.accusedId, passed: outcome.passed, correct, alarm: this.alarm, alarmAdded, ended };
  }
  submitAction(playerId, action) {
    if (this.phase !== 'Secret Choice') throw new Error('Actions are only accepted during Secret Choice');
    if (this.now() >= (this.actionDeadline ?? 0)) throw new Error('Action deadline passed');
    if (!this.playerIds.includes(playerId)) throw new Error('Not a player in this game');
    if (this.mole?.disabled && this.mole.isMole(playerId)) throw new Error('Mole is observing and cannot act');
    if (this.actions.has(playerId)) throw new Error('Action already submitted');
    if (!action || typeof action !== 'object' || !['attempt', 'pass'].includes(action.type)) throw new Error('Invalid action');
    if (action.type === 'attempt') {
      if (!GAME.LOCKS.includes(action.lock)) throw new Error('Invalid lock');
      if (!Number.isInteger(action.number) || !this.distribution.hands[playerId].includes(action.number)) throw new Error('Number is not in your hand');
      if (this.openLocks.has(action.lock)) return { ignored: true, retryable: true, reason: 'lock-open', submitted: false };
      this.actions.set(playerId, { type: 'attempt', lock: action.lock, number: action.number });
    } else this.actions.set(playerId, { type: 'pass' });
    if (this.activePlayers().every(id => this.actions.has(id))) return this.reveal();
    return { submitted: true, count: this.actions.size, required: this.activePlayers().length };
  }
  activePlayers() { return this.playerIds.filter(id => !(this.mole?.disabled && this.mole.isMole(id))); }
  resolveDeadline() {
    if (this.phase !== 'Secret Choice') return null;
    for (const id of this.activePlayers()) if (!this.actions.has(id)) this.actions.set(id, { type: 'pass' });
    return this.reveal();
  }
  reveal() {
    this.assertPhase('Secret Choice'); this.phase = 'Simultaneous Reveal';
    const actionRows = this.playerIds.map(id => ({ playerId: id, name: this.names[id] ?? 'Player', action: this.actions.get(id) ?? { type: 'pass' } }));
    const openedNow = [];
    const failedCounts = {};
    let errors = 0;
    for (const { action } of actionRows) {
      if (action.type !== 'attempt') continue;
      if (this.solution[action.lock] === action.number) {
        if (!this.openLocks.has(action.lock)) { this.openLocks.add(action.lock); openedNow.push(action.lock); }
      } else { errors++; failedCounts[action.lock] = (failedCounts[action.lock] ?? 0) + 1; }
    }
    this.alarm += errors;
    const roundEntry = { round: this.round, actions: actionRows.map(r => ({ ...r, action: { ...r.action } })), openedNow: [...openedNow], errors, alarm: this.alarm };
    this.history.push(roundEntry);
    this.phase = 'Result'; this.result = { round: this.round, openedNow, failedLocks: Object.entries(failedCounts).map(([lock, count]) => ({ lock, count })), errors, alarm: this.alarm, locks: this.lockStates() };
    // Crew victory takes precedence if all four open in this reveal, even at alarm 3+.
    const terminal = this.openLocks.size === 4 ? this.finish('Crew') : this.alarm >= GAME.ALARM_LIMIT ? this.finish(this.mole ? 'Mole' : 'Crew failed') : this.round >= GAME.MAX_ROUNDS ? this.finish(this.mole ? 'Mole' : 'Crew failed') : null;
    return { result: structuredClone(this.result), terminal, public: this.publicState() };
  }
  checkTerminal() {
    if (this.openLocks.size === 4) return this.finish('Crew');
    if (this.alarm >= GAME.ALARM_LIMIT) return this.finish(this.mole ? 'Mole' : 'Crew failed');
    return null;
  }
  finish(winner) {
    if (this.finishedAt) return this.finalHistory();
    this.finishedAt = this.now(); this.phase = 'Result'; this.winner = winner;
    return this.finalHistory();
  }
  nextRound() {
    if (this.phase !== 'Result') throw new Error('Round is not complete');
    if (this.finishedAt) throw new Error('Match has ended');
    if (this.round >= GAME.MAX_ROUNDS) return this.finish(this.mole ? 'Mole' : 'Crew failed');
    this.round++; this.phase = 'Next Round'; this.result = null; this.actions.clear(); this.phase = 'Briefing';
    return { phase: this.phase, round: this.round, private: this.privateBriefings(), public: this.publicState() };
  }
  expireTalk() { return this.talkExpired(); }
  expireChoice() { return this.resolveDeadline(); }
  addChat(playerId, text, timestamp = this.now()) {
    if (this.phase !== 'Talk Phase' || this.now() >= (this.talkDeadline ?? 0)) throw new Error('Chat is only available during Talk Phase');
    if (this.mole?.disabled && this.mole.isMole(playerId)) throw new Error('Observer cannot chat');
    const message = { playerId, name: this.names[playerId] ?? 'Player', text, timestamp };
    this.chat.push(message); if (this.chat.length > 100) this.chat.shift(); return message;
  }
  lockStates() {
    return GAME.LOCKS.map(lock => ({ lock, status: this.openLocks.has(lock) ? 'open' : 'sealed' }));
  }
  publicState() {
    return { phase: this.phase, round: this.round, alarm: this.alarm, locks: this.lockStates(), publicClues: structuredClone(this.puzzle.publicClues), players: this.playerIds.map(id => ({ id, name: this.names[id] ?? 'Player' })), moleMode: Boolean(this.mole), jamUsed: this.mole?.jamUsed ?? false, accusationUsed: this.accusations.used, activeAccusation: this.accusations.current ? { accusedId: this.accusations.current.accusedId, eligibleVoters: this.playerIds.filter(id => id !== this.accusations.current.accusedId) } : null, chat: [...this.chat] };
  }
  stateFor(playerId) {
    if (!this.playerIds.includes(playerId)) throw new Error('Not a player in this game');
    const privateData = this.privateBriefings()[playerId];
    return { ...this.publicState(), you: { id: playerId, ...privateData, actionSubmitted: this.actions.has(playerId), voteSubmitted: Boolean(this.accusations.current?.votes.has(playerId)) }, solution: undefined, distributions: undefined };
  }
  finalHistory() {
    return { winner: this.winner, round: this.round, alarm: this.alarm, locks: this.lockStates(), solution: { ...this.solution }, roles: Object.fromEntries(this.playerIds.map(id => [id, this.roleFor(id)])), hands: structuredClone(this.distribution.hands), publicClues: structuredClone(this.puzzle.publicClues), privateClues: structuredClone(this.puzzle.privateByPlayer), rounds: structuredClone(this.history) };
  }
  assertPhase(expected) { if (this.phase !== expected) throw new Error(`Expected ${expected}, found ${this.phase}`); }
  get remainingTalkSeconds() { return Math.max(0, Math.ceil(((this.talkDeadline ?? 0) - this.now()) / 1000)); }
}
