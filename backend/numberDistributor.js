import { GAME, isMoleMode } from './constants.js';

/**
 * Deal six distinct values to every seat. Values may appear in different players' hands.
 * The solution is selected before dealing so key ownership can be balanced deliberately.
 */
export function dealNumbers(playerIds, { moleId = null, solution, random = Math.random } = {}) {
  const n = playerIds.length;
  if (n < GAME.MIN_PLAYERS || n > GAME.MAX_PLAYERS) throw new Error('Player count must be 2–6');
  if (new Set(playerIds).size !== n) throw new Error('Player IDs must be unique');
  if (isMoleMode(n) && (!moleId || !playerIds.includes(moleId))) throw new Error('Mole mode requires a human seat');
  if (n <= 3 && moleId) throw new Error('Cooperative games cannot have a Mole');
  const keyValues = GAME.LOCKS.map(lock => solution?.[lock]);
  if (keyValues.some(value => !Number.isInteger(value) || !GAME.NUMBER_POOL.includes(value)) || new Set(keyValues).size !== GAME.GENUINE_KEYS) {
    throw new Error('Solution must assign four distinct numbers from 1–12');
  }

  const recipients = shuffle(playerIds.filter(id => id !== moleId), random);
  let keyOwners;
  if (n === 2) {
    // Exactly two distinct keys in each hand.
    keyOwners = [recipients[0], recipients[0], recipients[1], recipients[1]];
  } else if (n === 3 || n === 4) {
    // Three available crew seats receive the four distinct keys as 2, 1, 1.
    // At four seats, the Mole remains decoy-only by design.
    keyOwners = [recipients[0], recipients[0], recipients[1], recipients[2]];
  } else if (n === 5) {
    // Four crew seats: one distinct key per crew member.
    keyOwners = recipients.slice(0, 4);
  } else {
    // Six seats have five Crew members: four distinct Crew seats receive one key;
    // the remaining Crew seat and the Mole receive decoys only.
    keyOwners = recipients.slice(0, 4);
  }

  const keyHands = Object.fromEntries(playerIds.map(id => [id, []]));
  const shuffledKeys = shuffle(keyValues, random);
  for (let i = 0; i < shuffledKeys.length; i++) keyHands[keyOwners[i]].push(shuffledKeys[i]);

  const genuine = new Set(keyValues);
  const decoys = GAME.NUMBER_POOL.filter(value => !genuine.has(value));
  const hands = Object.fromEntries(playerIds.map(id => {
    const ownedKeys = keyHands[id];
    const fillers = shuffle(decoys, random).slice(0, 6 - ownedKeys.length);
    return [id, shuffle([...ownedKeys, ...fillers], random)];
  }));
  const sizes = playerIds.map(() => 6);
  const dealt = { hands, sizes, moleId: moleId ?? null };
  validateDeal(playerIds, dealt);
  return dealt;
}

/** Apply classifications from the already-chosen puzzle solution. Never re-roll lock values here. */
export function classifyNumbers(playerIds, dealt, solution, options = {}) {
  validateDeal(playerIds, dealt);
  const moleId = options.moleId ?? dealt.moleId ?? null;
  if (moleId !== (dealt.moleId ?? null)) throw new Error('Mole assignment does not match the number deal');
  const values = GAME.LOCKS.map(lock => solution?.[lock]);
  if (values.some(n => !Number.isInteger(n) || !GAME.NUMBER_POOL.includes(n)) || new Set(values).size !== GAME.GENUINE_KEYS) {
    throw new Error('Solution must assign four distinct numbers from 1–12');
  }
  const crewNumbers = new Set(playerIds.filter(id => id !== moleId).flatMap(id => dealt.hands[id]));
  if (values.some(number => !crewNumbers.has(number))) throw new Error('Every genuine key must be held by a crew player');
  const genuine = new Set(values);
  const classifications = Object.fromEntries(GAME.NUMBER_POOL.map(number => [number, genuine.has(number) ? 'key' : 'decoy']));
  if (moleId && dealt.hands[moleId].some(number => classifications[number] !== 'decoy')) throw new Error('Mole cannot receive genuine keys');
  return { hands: dealt.hands, sizes: dealt.sizes, classifications, moleId: moleId ?? null };
}

function validateDeal(playerIds, dealt) {
  if (!dealt || !dealt.hands || !Array.isArray(dealt.sizes) || dealt.sizes.length !== playerIds.length || Object.keys(dealt.hands).length !== playerIds.length) {
    throw new Error('Invalid number deal');
  }
  for (const [index, id] of playerIds.entries()) {
    const hand = dealt.hands[id];
    if (!Array.isArray(hand) || hand.length !== 6 || dealt.sizes[index] !== 6 || new Set(hand).size !== 6 || hand.some(value => !GAME.NUMBER_POOL.includes(value))) {
      throw new Error('Each hand must contain six unique numbers from 1–12');
    }
  }
}

export function shuffle(values, random = Math.random) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
