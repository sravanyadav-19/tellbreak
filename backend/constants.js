export const GAME = Object.freeze({
  MIN_PLAYERS: 2, MAX_PLAYERS: 6, NUMBER_POOL: Object.freeze(Array.from({ length: 12 }, (_, i) => i + 1)),
  LOCKS: Object.freeze(['A', 'B', 'C', 'D']), GENUINE_KEYS: 4, DECOYS: 8,
  MAX_ROUNDS: 6, STARTING_ALARM: 0, ALARM_LIMIT: 3, TALK_SECONDS: 30, RECONNECT_SECONDS: 60,
  PHASES: Object.freeze(['Briefing', 'Talk Phase', 'Secret Choice', 'Simultaneous Reveal', 'Result', 'Next Round'])
});
export const isMoleMode = n => n >= 4 && n <= 6;
