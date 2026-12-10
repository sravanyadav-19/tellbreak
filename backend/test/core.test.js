import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../constants.js';
import { dealNumbers, classifyNumbers, shuffle } from '../numberDistributor.js';
import { generatePuzzle, assertValidPuzzle } from '../clueGenerator.js';
import { countSolutions, clueIsTrue } from '../clueValidator.js';

function seeded(seed) { let x = seed >>> 0; return () => { x = (1664525 * x + 1013904223) >>> 0; return x / 4294967296; }; }

test('six-number hands balance true lock values across every supported player count', () => {
  for (let n = 2; n <= 6; n++) for (let seed = 1; seed <= 150; seed++) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`), moleId = n >= 4 ? ids[seed % n] : null;
    const random = seeded(seed * 19 + n);
    const keyValues = shuffle([...GAME.NUMBER_POOL], random).slice(0, 4);
    const solution = Object.fromEntries(GAME.LOCKS.map((lock, i) => [lock, keyValues[i]]));
    const dealt = dealNumbers(ids, { moleId, solution, random });
    const d = classifyNumbers(ids, dealt, solution, { moleId });
    assert.deepEqual(d.sizes, ids.map(() => 6));
    for (const id of ids) {
      const hand = d.hands[id];
      assert.equal(hand.length, 6);
      assert.equal(new Set(hand).size, 6);
      assert.ok(hand.every(number => GAME.NUMBER_POOL.includes(number)));
    }
    assert.equal(Object.values(d.classifications).filter(x => x === 'key').length, 4);
    assert.equal(Object.values(d.classifications).filter(x => x === 'decoy').length, 8);
    const crew = ids.filter(id => id !== moleId);
    const keyCounts = Object.fromEntries(ids.map(id => [id, Object.values(solution).filter(value => d.hands[id].includes(value)).length]));
    if (n === 2) assert.deepEqual(ids.map(id => keyCounts[id]), [2, 2]);
    if (n === 3) assert.deepEqual([...ids.map(id => keyCounts[id])].sort(), [1, 1, 2]);
    if (n === 4) {
      assert.equal(keyCounts[moleId], 0);
      assert.deepEqual(crew.map(id => keyCounts[id]).sort(), [1, 1, 2]);
    }
    if (n === 5) {
      assert.equal(keyCounts[moleId], 0);
      assert.deepEqual(crew.map(id => keyCounts[id]).sort(), [1, 1, 1, 1]);
    }
    if (n === 6) {
      assert.equal(keyCounts[moleId], 0);
      assert.deepEqual(crew.map(id => keyCounts[id]).sort(), [0, 1, 1, 1, 1]);
    }
    for (const key of Object.values(solution)) {
      assert.ok(crew.some(id => d.hands[id].includes(key)));
      assert.equal(d.classifications[key], 'key');
    }
    if (moleId) assert.ok(d.hands[moleId].every(x => d.classifications[x] === 'decoy'));
  }
});

test('clue generator holds every invariant across multiple deterministic seeds and player modes', { timeout: 180000 }, () => {
  for (let n = 2; n <= 6; n++) for (let seed = 1; seed <= 8; seed++) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`), moleId = n >= 4 ? ids[(seed * 3) % n] : null;
    const p = generatePuzzle({ playerIds: ids, moleId, random: seeded(seed * 311 + n) });
    assert.ok(Object.values(p.solution).every(x => x >= 1 && x <= 12));
    assert.equal(new Set(Object.values(p.solution)).size, 4);
    assert.ok(p.publicSolutionCount >= 5 && p.publicSolutionCount <= 60);
    assert.equal(countSolutions(p.publicClues), p.publicSolutionCount);
    const crew = ids.filter(id => id !== moleId);
    assert.equal(countSolutions([...p.publicClues, ...crew.map(id => p.privateByPlayer[id])]), 1);
    assert.equal(countSolutions([...p.publicClues, ...Object.values(p.privateByPlayer)]), 1);
    for (const clue of [...p.publicClues, ...Object.values(p.privateByPlayer)]) assert.ok(clueIsTrue(clue, p.solution));
    for (const id of ids) {
      const count = countSolutions([...p.publicClues, p.privateByPlayer[id]]);
      assert.ok(count > 1 && count < p.publicSolutionCount, `non-filler/non-decisive clue invariant, ${n} players seed ${seed}: ${count}`);
    }
  }
});

test('pre-briefing validator rejects altered truth assignments and misleading clue text', () => {
  const playerIds=['one','two']; const puzzle=generatePuzzle({playerIds,random:seeded(909)});
  assert.equal(assertValidPuzzle(puzzle,{playerIds}),true);
  const badSolution=structuredClone(puzzle); const used=new Set(Object.values(badSolution.solution));
  badSolution.solution.A=GAME.NUMBER_POOL.find(n=>!used.has(n));
  assert.throws(()=>assertValidPuzzle(badSolution,{playerIds}),/contradicts|solution/i);
  const badText=structuredClone(puzzle); badText.publicClues[0].text='Lock A is always 99.';
  assert.throws(()=>assertValidPuzzle(badText,{playerIds}),/text/i);
});

test('tutorial puzzles stay in the easy public candidate range', () => {
  for (let seed = 3; seed < 8; seed++) {
    const p = generatePuzzle({ playerIds: ['human','bot'], random: seeded(seed), easy: true });
    assert.ok(p.publicSolutionCount >= 5 && p.publicSolutionCount <= 12);
    assert.equal(countSolutions([...p.publicClues, ...Object.values(p.privateByPlayer)]), 1);
  }
});
