export function isOriginAllowed(origin, allowedOrigins) {
  // Native clients and same-origin requests may omit Origin; CORS is not authentication.
  return !origin || allowedOrigins.has(origin);
}

export function corsMiddleware(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !isOriginAllowed(origin, allowedOrigins)) {
      return res.status(403).json({ error: { code: 'origin_not_allowed', message: 'This origin is not allowed.' } });
    }
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  };
}
