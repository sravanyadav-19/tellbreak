export class MoleManager {
  constructor(moleId) { this.moleId = moleId; this.jamUsed = false; this.disabled = false; }
  canJam(actorId, phase) { return actorId === this.moleId && !this.disabled && !this.jamUsed && phase === 'Talk Phase'; }
  jam(actorId, phase, secondsLeft) {
    if (!this.canJam(actorId, phase)) throw new Error('Jam is not available');
    this.jamUsed = true; return Math.max(0, secondsLeft - Math.min(10, Math.max(0, secondsLeft)));
  }
  disable() { this.disabled = true; }
  isMole(id) { return id === this.moleId; }
}
