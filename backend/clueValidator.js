import { GAME } from './constants.js';

export function enumerateSolutions(clues = []) {
  const out = [];
  const used = new Set();
  const row = {};
  function visit(i) {
    if (i === GAME.LOCKS.length) {
      if (clues.every(c => testClue(c, row))) out.push({ ...row });
      return;
    }
    const lock = GAME.LOCKS[i];
    for (const number of GAME.NUMBER_POOL) {
      if (used.has(number)) continue;
      row[lock] = number; used.add(number); visit(i + 1); used.delete(number);
    }
  }
  visit(0); return out;
}
export function countSolutions(clues = []) { return enumerateSolutions(clues).length; }
export function testClue(clue, s) {
  const { type, lock, a, b, value } = clue;
  switch (type) {
    case 'odd': return s[lock] % 2 === 1;
    case 'even': return s[lock] % 2 === 0;
    case 'greater': return s[lock] > value;
    case 'less': return s[lock] < value;
    case 'between': return s[lock] >= a && s[lock] <= b;
    case 'sum': return s[a] + s[b] === value;
    case 'twice': return s[a] === 2 * s[b];
    case 'greaterThan': return s[a] > s[b];
    case 'differentParity': return s[a] % 2 !== s[b] % 2;
    case 'sameParity': return s[a] % 2 === s[b] % 2;
    case 'largest': return s[lock] === Math.max(...Object.values(s));
    case 'smallest': return s[lock] === Math.min(...Object.values(s));
    default: throw new Error(`Unknown clue type: ${type}`);
  }
}
export function clueIsTrue(clue, solution) { return testClue(clue, solution); }
export function solutionMatches(clues, solution) { return clues.every(c => testClue(c, solution)); }
