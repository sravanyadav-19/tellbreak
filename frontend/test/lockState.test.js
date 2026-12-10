import test from 'node:test';
import assert from 'node:assert/strict';
import { isLockSelectable, orderedLockStates, selectableLockStates } from '../src/lockState.js';

test('lock cards normalize by lock key, not incoming array order, including A solved last', () => {
  const records = [
    { lock: 'B', status: 'open' },
    { lock: 'C', status: 'open' },
    { lock: 'D', status: 'open' },
    { lock: 'A', status: 'open' }
  ];
  assert.deepEqual(orderedLockStates(records), [
    { lock: 'A', status: 'open' }, { lock: 'B', status: 'open' },
    { lock: 'C', status: 'open' }, { lock: 'D', status: 'open' }
  ]);
});

test('missing or unknown lock statuses fail closed as sealed', () => {
  assert.deepEqual(orderedLockStates([{ lock: 'B', status: 'open' }, { lock: 'A', status: 'wrong' }]), [
    { lock: 'A', status: 'sealed' }, { lock: 'B', status: 'open' },
    { lock: 'C', status: 'sealed' }, { lock: 'D', status: 'sealed' }
  ]);
});

test('opened locks are excluded from action selection and cannot be submitted by the UI', () => {
  const locks = [{ lock: 'A', status: 'open' }, { lock: 'B', status: 'sealed' }];
  assert.deepEqual(selectableLockStates(locks), [
    { lock: 'B', status: 'sealed' }, { lock: 'C', status: 'sealed' }, { lock: 'D', status: 'sealed' }
  ]);
  assert.equal(isLockSelectable(locks, 'A'), false);
  assert.equal(isLockSelectable(locks, 'B'), true);
});
