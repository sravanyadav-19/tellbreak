import { GAME } from './constants.js';
import { enumerateSolutions, testClue } from './clueValidator.js';
import { shuffle } from './numberDistributor.js';

export function generatePuzzle({ playerIds, moleId = null, random = Math.random, maxAttempts = 500, easy = false, numberPool = GAME.NUMBER_POOL } = {}) {
  if (!Array.isArray(playerIds) || playerIds.length < 2 || playerIds.length > 6) throw new Error('Puzzle requires 2–6 seats');
  if (!Array.isArray(numberPool) || numberPool.length < GAME.GENUINE_KEYS || numberPool.some(n => !GAME.NUMBER_POOL.includes(n)) || new Set(numberPool).size !== numberPool.length) throw new Error('Eligible solution numbers must contain at least four unique values from 1–12');
  const crew = playerIds.filter(id => id !== moleId);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = randomSolution(random, numberPool);
    const pool = candidateClues(solution);
    const publicClues = choosePublic(pool, solution, random, easy ? 12 : 60);
    const publicCandidates = enumerateSolutions(publicClues);
    if (publicCandidates.length < 5 || publicCandidates.length > (easy ? 12 : 60)) continue;
    const crewClues = choosePrivateSet(crew.length, pool, publicClues, publicCandidates, solution, random);
    if (!crewClues) continue;
    const privateByPlayer = {};
    crew.forEach((id, i) => { privateByPlayer[id] = crewClues[i]; });
    if (moleId) {
      const moleClue = chooseMoleClue(pool, publicClues, solution, random);
      if (!moleClue) continue;
      privateByPlayer[moleId] = moleClue;
    }
    const all = [...publicClues, ...Object.values(privateByPlayer)];
    if (enumerateSolutions(all).length !== 1) continue;
    if (moleId && enumerateSolutions([...publicClues, ...crew.map(id => privateByPlayer[id])]).length !== 1) continue;
    if (Object.values(privateByPlayer).some(c => {
      const size = enumerateSolutions([...publicClues, c]).length;
      return size <= 1 || size >= publicCandidates.length;
    })) continue;
    return { solution, publicClues, privateByPlayer, publicSolutionCount: publicCandidates.length, attempts: attempt + 1 };
  }
  throw new Error(`Could not generate a valid puzzle after ${maxAttempts} attempts`);
}

/** Hard boundary check run by GameEngine before any briefing is emitted. */
export function assertValidPuzzle(puzzle, { playerIds, moleId = null, easy = false } = {}) {
  const locks = Object.keys(puzzle?.solution ?? {});
  const values = GAME.LOCKS.map(lock => puzzle?.solution?.[lock]);
  if (locks.length !== GAME.LOCKS.length || GAME.LOCKS.some(lock => !locks.includes(lock)) || values.some(n => !Number.isInteger(n) || !GAME.NUMBER_POOL.includes(n)) || new Set(values).size !== GAME.GENUINE_KEYS) {
    throw new Error('Puzzle rejected: solution must assign four distinct lock numbers');
  }
  if (!Array.isArray(puzzle.publicClues) || !puzzle.privateByPlayer || !playerIds || playerIds.some(id => !puzzle.privateByPlayer[id]) || Object.keys(puzzle.privateByPlayer).length !== playerIds.length) {
    throw new Error('Puzzle rejected: clue roster does not match player seats');
  }
  const publicCandidates = enumerateSolutions(puzzle.publicClues);
  const maxPublic = easy ? 12 : 60;
  if (publicCandidates.length < 5 || publicCandidates.length > maxPublic || puzzle.publicSolutionCount !== publicCandidates.length) {
    throw new Error('Puzzle rejected: public clue solution count is outside the allowed range');
  }
  const allClues = [...puzzle.publicClues, ...Object.values(puzzle.privateByPlayer)];
  if (allClues.some(clue => !clue || typeof clue.text !== 'string' || clue.text !== formatClue(clue))) throw new Error('Puzzle rejected: clue text does not match its validated predicate');
  if (allClues.some(clue => !testClue(clue, puzzle.solution))) throw new Error('Puzzle rejected: a clue contradicts the true lock solution');
  const fullSolutions = enumerateSolutions(allClues);
  if (fullSolutions.length !== 1 || !matches(fullSolutions[0], puzzle.solution)) throw new Error('Puzzle rejected: combined clues do not uniquely match the true solution');
  const crewIds = playerIds.filter(id => id !== moleId);
  const crewSolutions = enumerateSolutions([...puzzle.publicClues, ...crewIds.map(id => puzzle.privateByPlayer[id])]);
  if (crewSolutions.length !== 1 || !matches(crewSolutions[0], puzzle.solution)) throw new Error('Puzzle rejected: crew clues do not uniquely identify the true solution');
  for (const id of playerIds) {
    const count = enumerateSolutions([...puzzle.publicClues, puzzle.privateByPlayer[id]]).length;
    if (count <= 1 || count >= publicCandidates.length) throw new Error(`Puzzle rejected: ${id}'s private clue is filler or decisive`);
  }
  return true;
}

function randomSolution(random, numberPool = GAME.NUMBER_POOL) {
  const nums = shuffle([...numberPool], random).slice(0, 4);
  return Object.fromEntries(GAME.LOCKS.map((lock, i) => [lock, nums[i]]));
}
function candidateClues(s) {
  const clues = [];
  const add = c => { c.text = formatClue(c); clues.push(c); };
  for (const lock of GAME.LOCKS) {
    const n = s[lock]; add({ type: n % 2 ? 'odd' : 'even', lock });
    for (let v = 1; v <= 12; v++) {
      if (n > v) add({ type: 'greater', lock, value: v });
      if (n < v) add({ type: 'less', lock, value: v });
    }
    for (let a = 1; a <= n; a++) for (let b = n; b <= 12; b++) if (a !== b) add({ type: 'between', lock, a, b });
    add({ type: 'largest', lock }); add({ type: 'smallest', lock });
  }
  for (let i = 0; i < GAME.LOCKS.length; i++) for (let j = i + 1; j < GAME.LOCKS.length; j++) {
    const a = GAME.LOCKS[i], b = GAME.LOCKS[j];
    add({ type: 'sum', a, b, value: s[a] + s[b] });
    if (s[a] === 2 * s[b]) add({ type: 'twice', a, b });
    if (s[b] === 2 * s[a]) add({ type: 'twice', a: b, b: a });
    if (s[a] > s[b]) add({ type: 'greaterThan', a, b });
    if (s[b] > s[a]) add({ type: 'greaterThan', a: b, b: a });
    add({ type: s[a] % 2 === s[b] % 2 ? 'sameParity' : 'differentParity', a, b });
  }
  const seen = new Set();
  return clues.filter(c => { const k = JSON.stringify(c); if (seen.has(k)) return false; seen.add(k); return testClue(c, s); });
}
function choosePublic(pool, solution, random, maxCandidates = 60) {
  let current = [];
  let candidates = enumerateSolutions();
  const remaining = shuffle(pool, random);
  for (const clue of remaining) {
    if (candidates.length <= maxCandidates) break;
    const next = candidates.filter(s => testClue(clue, s));
    if (next.length >= 5 && next.length < candidates.length) { current.push(clue); candidates = next; }
  }
  return current;
}
function choosePrivateSet(count, pool, publicClues, publicCandidates, solution, random) {
  const individuallyUseful = pool.filter(c => {
    const n = publicCandidates.reduce((sum, s) => sum + (testClue(c, s) ? 1 : 0), 0);
    return n > 1 && n < publicCandidates.length;
  });
  if (individuallyUseful.length < count) return null;
  let nodes = 0;
  function dfs(candidates, chosen, used) {
    if (chosen.length === count) return candidates.length === 1 && matches(candidates[0], solution) ? chosen : null;
    if (++nodes > 30000) return null;
    const shuffled = shuffle(individuallyUseful.filter(c => !used.has(JSON.stringify(c))), random);
    for (const clue of shuffled.slice(0, 120)) {
      const next = candidates.filter(s => testClue(clue, s));
      if (!next.length || next.length >= candidates.length) continue;
      if (chosen.length === count - 1 && next.length !== 1) continue;
      const result = dfs(next, [...chosen, clue], new Set([...used, JSON.stringify(clue)]));
      if (result) return result;
    }
    return null;
  }
  return dfs(publicCandidates, [], new Set());
}
function chooseMoleClue(pool, publicClues, solution, random) {
  const n = enumerateSolutions(publicClues).length;
  const candidates = shuffle(pool, random).filter(c => {
    const count = enumerateSolutions([...publicClues, c]).length;
    return count > 1 && count < n;
  });
  return candidates[0] ?? null;
}
function matches(a, b) { return GAME.LOCKS.every(k => a[k] === b[k]); }
export function formatClue(c) {
  const L = x => `Lock ${x}`;
  switch (c.type) {
    case 'odd': return `${L(c.lock)} contains an odd number.`;
    case 'even': return `${L(c.lock)} contains an even number.`;
    case 'greater': return `${L(c.lock)} is greater than ${c.value}.`;
    case 'less': return `${L(c.lock)} is less than ${c.value}.`;
    case 'between': return `${L(c.lock)} is between ${c.a} and ${c.b}, inclusive.`;
    case 'sum': return `${L(c.a)} + ${L(c.b)} = ${c.value}.`;
    case 'twice': return `${L(c.a)} is twice ${L(c.b)}.`;
    case 'greaterThan': return `${L(c.a)} is greater than ${L(c.b)}.`;
    case 'differentParity': return `${L(c.a)} and ${L(c.b)} have different parity.`;
    case 'sameParity': return `${L(c.a)} and ${L(c.b)} have the same parity.`;
    case 'largest': return `${L(c.lock)} contains the largest number.`;
    case 'smallest': return `${L(c.lock)} contains the smallest number.`;
    default: throw new Error(`Unknown clue template ${c.type}`);
  }
}
