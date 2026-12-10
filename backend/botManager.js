import { enumerateSolutions } from './clueValidator.js';

// Receives a seat-filtered view only. It has no engine or room reference by design.
export function chooseBotAction(view) {
  const me = view.you;
  if (!me || !Array.isArray(me.numbers)) return { type: 'pass' };
  const clues = [...(view.publicClues ?? []), me.privateClue];
  const candidates = enumerateSolutions(clues);
  for (const lock of view.locks ?? []) {
    if (lock.status === 'open') continue;
    const values = new Set(candidates.map(s => s[lock.lock]));
    if (values.size === 1) {
      const number = [...values][0];
      if (me.numbers.includes(number)) return { type: 'attempt', lock: lock.lock, number };
    }
  }
  return { type: 'pass' };
}
export function tutorialGuide(round = 1) {
  if (round === 1) return 'Tip: share your private clue with the crew, but only your own numbers are visible to you. Combine clues to narrow each lock.';
  return 'Tip: compare the remaining candidate numbers for unopened locks, then submit one attempt or pass.';
}
