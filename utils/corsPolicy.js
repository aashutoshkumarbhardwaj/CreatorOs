function parseOrigin(value) {
  try {
    const parsed = new URL(value.trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch (_) {
    return null;
  }
}

function configuredOrigins(env = process.env) {
  const values = [
    ...(env.CORS_ALLOWED_ORIGINS || '').split(','),
    env.SITE_URL || '',
    env.APP_URL || '',
    env.BASE_URL || '',
  ];
  return new Set(values.map(parseOrigin).filter(Boolean));
}

function isAllowedOrigin(origin, env = process.env) {
  // Non-browser clients omit Origin and are not governed by CORS.
  if (!origin) return true;
  const normalized = parseOrigin(origin);
  if (!normalized) return false;
  if (configuredOrigins(env).has(normalized)) return true;

  if (env.NODE_ENV !== 'production') {
    try {
      const { hostname, protocol } = new URL(normalized);
      return protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
    } catch (_) {
      return false;
    }
  }
  return false;
}

function originCallback(origin, callback) {
  callback(null, isAllowedOrigin(origin));
}

module.exports = { parseOrigin, configuredOrigins, isAllowedOrigin, originCallback };
