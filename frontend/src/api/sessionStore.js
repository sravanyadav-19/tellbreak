const SESSION_KEY = 'tellbreak-session';

function browserStorage() {
  try { return globalThis.localStorage; }
  catch { return null; }
}

export function readSavedSession(storage = browserStorage()) {
  try {
    const value = JSON.parse(storage?.getItem(SESSION_KEY) || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch {
    clearSavedSession(storage);
    return null;
  }
}

export function saveSession(session, storage = browserStorage()) {
  if (!session?.code || !session?.token || !session?.name || !storage) return false;
  try {
    storage.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedSession(storage = browserStorage()) {
  try { storage?.removeItem(SESSION_KEY); }
  catch { /* Storage may be disabled or unavailable; clearing is best-effort. */ }
}
