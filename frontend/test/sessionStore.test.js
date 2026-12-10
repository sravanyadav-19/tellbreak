import test from 'node:test';
import assert from 'node:assert/strict';
import { readSavedSession, saveSession, clearSavedSession } from '../src/api/sessionStore.js';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    has(key) { return values.has(key); }
  };
}

test('session store saves, reads, and clears session without recursion', () => {
  const storage = createStorage();
  const session = { code: 'AB123', token: 'opaque-token', name: 'Player', playerId: 'player-1' };
  assert.equal(saveSession(session, storage), true);
  assert.deepEqual(readSavedSession(storage), session);
  clearSavedSession(storage);
  assert.equal(storage.has('tellbreak-session'), false);
  assert.equal(readSavedSession(storage), null);
});

test('invalid stored JSON is cleared and does not break the app', () => {
  const storage = createStorage({ 'tellbreak-session': '{broken json' });
  assert.equal(readSavedSession(storage), null);
  assert.equal(storage.has('tellbreak-session'), false);
});

test('storage failures are handled defensively', () => {
  const brokenStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); }
  };
  assert.equal(readSavedSession(brokenStorage), null);
  assert.equal(saveSession({ code: 'A', token: 'B', name: 'C' }, brokenStorage), false);
  assert.doesNotThrow(() => clearSavedSession(brokenStorage));
});
