/**
 * logger.js — Simple console logger with sensitive-field redaction.
 */

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
]);

function redactValue(value) {
  if (!value || typeof value !== 'object') return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }

  const cleaned = {};
  for (const [key, item] of Object.entries(value)) {
    cleaned[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : redactValue(item);
  }
  return cleaned;
}

function writeLog(method, first, second) {
  if (typeof first === 'string') {
    if (second !== undefined) {
      method(first, redactValue(second));
    } else {
      method(first);
    }
    return;
  }

  if (typeof second === 'string') {
    method(second, redactValue(first));
    return;
  }

  method(redactValue(first));
}

export const logger = {
  debug(first, second) {
    if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      writeLog(console.log, first, second);
    }
  },
  info(first, second) {
    writeLog(console.log, first, second);
  },
  warn(first, second) {
    writeLog(console.warn, first, second);
  },
  error(first, second) {
    writeLog(console.error, first, second);
  },
};
