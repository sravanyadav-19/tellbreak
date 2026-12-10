import test from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest, ApiError } from '../src/api/httpClient.js';

test('HTTP client sends JSON and bearer auth and parses successful JSON', async () => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url, init };
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const result = await apiRequest('/api/rooms', { method: 'POST', token: 'test-session-token-123456789', body: { name: 'Alpha' } });
    assert.deepEqual(result, { ok: true });
    assert.equal(request.url, '/api/rooms');
    assert.equal(request.init.headers.Authorization, 'Bearer test-session-token-123456789');
    assert.equal(request.init.headers['Content-Type'], 'application/json');
    assert.equal(request.init.credentials, 'omit');
  } finally { globalThis.fetch = originalFetch; }
});

test('HTTP client returns structured, user-safe API errors', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'room_full', message: 'Room is full.' } }), { status: 409 });
  try {
    await assert.rejects(apiRequest('/api/rooms/ABCDE'), error => error instanceof ApiError && error.status === 409 && error.code === 'room_full' && error.message === 'Room is full.');
  } finally { globalThis.fetch = originalFetch; }
});
