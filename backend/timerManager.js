export class TimerManager {
  constructor(onExpire = () => {}) { this.onExpire = onExpire; this.handle = null; this.endAt = null; }
  start(seconds) { this.stop(); this.endAt = Date.now() + Math.max(0, seconds) * 1000; this.handle = setTimeout(() => { this.handle = null; this.endAt = null; this.onExpire(); }, Math.max(0, seconds) * 1000); }
  remaining() { return this.endAt == null ? 0 : Math.max(0, Math.ceil((this.endAt - Date.now()) / 1000)); }
  cut(seconds) { const remaining = this.remaining(); this.start(Math.max(0, remaining - seconds)); return this.remaining(); }
  stop() { if (this.handle) clearTimeout(this.handle); this.handle = null; this.endAt = null; }
}
