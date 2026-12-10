const viteEnv = import.meta.env || {};

function normalizeUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  return value.trim().replace(/\/+$/, '');
}

export function resolveApiConfig(env = viteEnv, production = Boolean(viteEnv.PROD)) {
  const apiUrl = normalizeUrl(env.VITE_API_URL);
  const socketUrl = normalizeUrl(env.VITE_SOCKET_URL);
  const originProblem = value => {
    if (!value) return false;
    try {
      const url = new URL(value);
      return !['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' || Boolean(url.search || url.hash);
    } catch { return true; }
  };
  const missing = production && (!apiUrl || !socketUrl);
  const badOrigin = originProblem(apiUrl) || originProblem(socketUrl);
  const insecureProduction = production && [apiUrl, socketUrl].some(value => value && !value.startsWith('https://'));
  const error = missing
    ? 'Production API configuration is missing. Set VITE_API_URL and VITE_SOCKET_URL in the frontend deployment settings.'
    : badOrigin
      ? 'API and Socket.IO settings must be valid origin URLs without a path.'
      : insecureProduction
        ? 'Production API and Socket.IO URLs must use HTTPS.'
        : '';
  return { apiUrl, socketUrl: socketUrl || undefined, error };
}

export const { apiUrl: API_BASE_URL, socketUrl: SOCKET_URL, error: CONFIG_ERROR } = resolveApiConfig();
