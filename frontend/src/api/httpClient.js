import { API_BASE_URL, CONFIG_ERROR } from './config.js';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'network_error' } = {}) {
    super(message); this.name = 'ApiError'; this.status = status; this.code = code;
  }
}

export async function apiRequest(path, { method = 'GET', token, body, signal } = {}) {
  if (CONFIG_ERROR) throw new ApiError(CONFIG_ERROR, { code: 'configuration_error' });
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal,
      credentials: 'omit', cache: 'no-store'
    });
  } catch {
    throw new ApiError('The game server could not be reached. Check your connection and try again.');
  }
  let payload;
  try { payload = await response.json(); } catch { throw new ApiError('The game server returned an invalid response.', { status: response.status }); }
  if (!response.ok) {
    const error = payload?.error;
    throw new ApiError(error?.message || 'The request could not be completed.', { status: response.status, code: error?.code || 'request_failed' });
  }
  return payload;
}
