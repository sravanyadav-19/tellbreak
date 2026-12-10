const LOCK_ORDER = ['A', 'B', 'C', 'D'];

/** Normalize server lock records by identifier, never by incoming array position. */
export function orderedLockStates(locks = []) {
  const byLock = new Map(locks.map(item => [item.lock, item.status]));
  return LOCK_ORDER.map(lock => ({ lock, status: byLock.get(lock) === 'open' ? 'open' : 'sealed' }));
}

export function selectableLockStates(locks = []) {
  return orderedLockStates(locks).filter(({ status }) => status !== 'open');
}

export function isLockSelectable(locks = [], lock) {
  return selectableLockStates(locks).some(item => item.lock === lock);
}
