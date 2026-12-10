export class AccusationManager {
  constructor(playerIds) { this.playerIds = [...playerIds]; this.used = false; this.current = null; }
  start(accuserId, accusedId) {
    if (this.used) throw new Error('Accusation already used');
    if (!this.playerIds.includes(accuserId) || !this.playerIds.includes(accusedId) || accuserId === accusedId) throw new Error('Invalid accusation target');
    this.used = true; this.current = { accuserId, accusedId, votes: new Map() };
    return { accusedId, eligibleVoters: this.playerIds.filter(id => id !== accusedId) };
  }
  vote(voterId, voteMole) {
    if (!this.current) throw new Error('No active vote');
    if (!this.playerIds.includes(voterId) || voterId === this.current.accusedId) throw new Error('Not eligible to vote');
    if (this.current.votes.has(voterId)) throw new Error('Vote already submitted');
    if (typeof voteMole !== 'boolean') throw new Error('Vote must be boolean');
    this.current.votes.set(voterId, voteMole);
    const eligible = this.playerIds.filter(id => id !== this.current.accusedId);
    if (this.current.votes.size < eligible.length) return null;
    const result = this.outcome(); this.current = null; return result;
  }
  close() {
    if (!this.current) return null;
    for (const id of this.playerIds.filter(id => id !== this.current.accusedId)) if (!this.current.votes.has(id)) this.current.votes.set(id, false);
    const result = this.outcome(); this.current = null; return result;
  }
  outcome() {
    const eligible = this.playerIds.filter(id => id !== this.current.accusedId);
    const yes = [...this.current.votes.values()].filter(Boolean).length;
    const majority = Math.floor(eligible.length / 2) + 1;
    return { passed: yes >= majority, accusedId: this.current.accusedId, yes, required: majority };
  }
}
