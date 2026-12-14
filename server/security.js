import crypto from 'node:crypto';

const ENC_PREFIX = 'enc:v1:';

function deriveKey(seed) {
  return crypto.scryptSync(String(seed || 'flowops-local-fallback-key'), 'flowops-aes256-salt-v1', 32);
}

export function isEncryptedValue(value) {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

export function encryptSecret(plaintext, secretSeed) {
  const raw = String(plaintext ?? '').trim();
  if (!raw) return '';
  if (isEncryptedValue(raw)) return raw;
  const key = deriveKey(secretSeed);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(stored, secretSeed) {
  const val = String(stored ?? '').trim();
  if (!val) return '';
  if (!isEncryptedValue(val)) return val;
  const parts = val.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, cipherHex] = parts;
    const key = deriveKey(secretSeed);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const plain = Buffer.concat([decipher.update(Buffer.from(cipherHex, 'hex')), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Validate input payloads without external schema libraries.
 * Supports string, email, number, integer, boolean, enum, length and numeric bounds.
 */
export function validateBody(schema, rawBody) {
  const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody : {};
  const details = [];
  const data = { ...body };

  for (const [field, rule] of Object.entries(schema)) {
    const val = body[field];
    const isEmpty = val === undefined || val === null || (typeof val === 'string' && val.trim() === '');

    if (rule.required && isEmpty) {
      details.push(`${field} is required`);
      continue;
    }
    if (isEmpty) continue;

    if (rule.type === 'string' || rule.type === 'email') {
      if (typeof val !== 'string') {
        details.push(`${field} must be a string`);
        continue;
      }
      const trimmed = val.trim();
      if (rule.minLen && trimmed.length < rule.minLen) details.push(`${field} must be at least ${rule.minLen} chars`);
      if (rule.maxLen && trimmed.length > rule.maxLen) details.push(`${field} must be at most ${rule.maxLen} chars`);
      if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        details.push(`${field} must be a valid email address`);
      }
      data[field] = trimmed;
    } else if (rule.type === 'integer' || rule.type === 'number') {
      const num = Number(val);
      if (!Number.isFinite(num)) {
        details.push(`${field} must be a valid number`);
        continue;
      }
      if (rule.type === 'integer' && !Number.isInteger(num)) {
        details.push(`${field} must be an integer`);
        continue;
      }
      if (rule.min !== undefined && num < rule.min) details.push(`${field} must be >= ${rule.min}`);
      if (rule.max !== undefined && num > rule.max) details.push(`${field} must be <= ${rule.max}`);
      data[field] = num;
    } else if (rule.type === 'boolean') {
      data[field] = Boolean(val);
    }

    if (rule.enum && !rule.enum.includes(data[field])) {
      details.push(`${field} must be one of: ${rule.enum.join(', ')}`);
    }
  }

  if (details.length > 0) {
    return { ok: false, error: `Validation failed: ${details[0]}`, code: 'VALIDATION_ERROR', details };
  }
  return { ok: true, data };
}

export function validateMiddleware(schema) {
  return (req, res, next) => {
    const result = validateBody(schema, req.body);
    if (!result.ok) {
      return res.status(400).json({ ok: false, error: result.error, code: result.code, details: result.details });
    }
    req.validated = result.data;
    next();
  };
}

/**
 * In-memory sliding-window rate limiter with standard headers.
 */
export function createRateLimiter({
  windowMs = 60_000,
  max = 300,
  prefix = 'global',
  message = 'Too many requests — please slow down and retry shortly.',
} = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const clientIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
    const bucketKey = `${prefix}:${clientIp}`;
    const cutoff = now - windowMs;

    let timestamps = hits.get(bucketKey) || [];
    timestamps = timestamps.filter((t) => t > cutoff);

    if (hits.size > 2000) {
      for (const [k, arr] of hits.entries()) {
        const active = arr.filter((t) => t > cutoff);
        if (active.length === 0) hits.delete(k);
        else hits.set(k, active);
      }
    }

    const resetSec = Math.ceil((timestamps[0] ? timestamps[0] + windowMs - now : windowMs) / 1000);
    res.setHeader('X-RateLimit-Limit', String(max));

    if (timestamps.length >= max) {
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.max(1, resetSec)));
      return res.status(429).json({
        ok: false,
        error: message,
        code: 'RATE_LIMITED',
        retry_after_seconds: Math.max(1, resetSec),
      });
    }

    timestamps.push(now);
    hits.set(bucketKey, timestamps);
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - timestamps.length)));
    res.setHeader('X-RateLimit-Reset', String(Math.max(1, resetSec)));
    next();
  };
}

export function sendError(res, status, error, code = 'BAD_REQUEST', extra = {}) {
  return res.status(status).json({ ok: false, error, code, ...extra });
}
