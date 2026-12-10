import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiConfig } from '../src/api/config.js';

test('development config may use the same-origin Vite proxy', () => {
  assert.deepEqual(resolveApiConfig({ VITE_API_URL: '', VITE_SOCKET_URL: '' }, false), { apiUrl: '', socketUrl: undefined, error: '' });
});

test('production requires both backend origins and HTTPS', () => {
  assert.match(resolveApiConfig({}, true).error, /missing/i);
  assert.match(resolveApiConfig({ VITE_API_URL: 'http://api.example.com', VITE_SOCKET_URL: 'https://socket.example.com' }, true).error, /HTTPS/i);
  assert.equal(resolveApiConfig({ VITE_API_URL: 'https://api.example.com', VITE_SOCKET_URL: 'https://api.example.com' }, true).error, '');
});

test('backend settings must be origin-only URLs', () => {
  assert.match(resolveApiConfig({ VITE_API_URL: 'https://api.example.com/v1', VITE_SOCKET_URL: 'https://api.example.com' }, false).error, /origin URLs/i);
});
