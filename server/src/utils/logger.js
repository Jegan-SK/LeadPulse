const SENSITIVE_KEY_PATTERN = /password|secret|token|authorization|api_?key/i;

export function redactSensitive(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
      .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
      .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
  }
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return value;
}

export const logger = {
  info(message, meta) {
    if (process.env.NODE_ENV === 'test') return;
    if (meta) {
      console.log(JSON.stringify({ level: 'info', message, ...redactSensitive(meta) }));
    } else {
      console.log(JSON.stringify({ level: 'info', message }));
    }
  },
  warn(message, meta) {
    if (meta) {
      console.warn(JSON.stringify({ level: 'warn', message, ...redactSensitive(meta) }));
    } else {
      console.warn(JSON.stringify({ level: 'warn', message }));
    }
  },
  error(message, meta) {
    if (meta) {
      console.error(JSON.stringify({ level: 'error', message, ...redactSensitive(meta) }));
    } else {
      console.error(JSON.stringify({ level: 'error', message }));
    }
  },
};
