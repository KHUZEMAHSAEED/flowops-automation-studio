import crypto from 'node:crypto';
import { clearProspectOverrides, getAllSettings, getDb, getSecretSetting, getSetting, nowStamp, plain, plainAll, setSetting } from './db.js';

function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET.trim();
  }
  let secret = getSecretSetting('jwt_secret', '').trim();
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    setSetting('jwt_secret', secret);
  }
  return secret;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

export function signJwt(payload, expiresInSeconds = 60 * 60 * 24 * 7) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }));
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${signature}`;
}

export function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(base64UrlDecode(body));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function extractAuthUser(req) {
  const auth = String(req.get('authorization') || '');
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const claims = verifyJwt(match[1].trim());
  if (!claims?.sub) return null;
  const user = plain(getDb().prepare('SELECT id, email, name, role, created_at FROM users WHERE id = ?').get(Number(claims.sub)));
  return user || null;
}

export function snapshotCurrentOverrides() {
  const settings = getAllSettings();
  const overrides = {};
  for (const [k, v] of Object.entries(settings)) {
    if (k.startsWith('prospect_') && v) {
      overrides[k] = v;
    }
  }
  return overrides;
}

export function applyWorkspaceSettings(workspace) {
  if (!workspace) return;
  const db = getDb();
  setSetting('active_workspace_id', String(workspace.id));
  setSetting('market_mode', workspace.market_mode || 'pk');
  setSetting('lang_mode', workspace.lang_mode || 'en');
  setSetting('agency_name', workspace.agency_name || 'FlowOps Automation Studio');

  clearProspectOverrides(db);
  let parsed = {};
  try {
    parsed = JSON.parse(workspace.prospect_overrides_json || '{}');
  } catch {
    parsed = {};
  }
  for (const [k, v] of Object.entries(parsed)) {
    if (k.startsWith('prospect_') && typeof v === 'string' && v.trim()) {
      setSetting(k, v.trim());
    }
  }
}

export function sanitizeWorkspace(row) {
  if (!row) return null;
  let overrides = {};
  try {
    overrides = JSON.parse(row.prospect_overrides_json || '{}');
  } catch {
    overrides = {};
  }
  return {
    id: row.id,
    workspace_code: row.workspace_code,
    name: row.name,
    slug: row.slug,
    owner_id: row.owner_id,
    is_private: Boolean(row.is_private),
    is_default: Boolean(row.is_default),
    market_mode: row.market_mode,
    lang_mode: row.lang_mode,
    agency_name: row.agency_name,
    prospect_overrides: overrides,
    share_token: row.share_token,
    created_at: row.created_at,
  };
}

export function listVisibleWorkspaces(user = null) {
  const db = getDb();
  const rows = user
    ? plainAll(db.prepare('SELECT * FROM workspaces WHERE is_private = 0 OR owner_id = ? ORDER BY id ASC').all(user.id))
    : plainAll(db.prepare('SELECT * FROM workspaces WHERE is_private = 0 ORDER BY id ASC').all());
  return rows.map(sanitizeWorkspace);
}

export function seedWorkspacesAndUsers(db) {
  db.exec(`
    DELETE FROM workspaces;
    DELETE FROM users;
    DELETE FROM sqlite_sequence WHERE name IN ('workspaces', 'users');
  `);

  const stamp = nowStamp(-3600000);
  const adminHash = hashPassword('flowops123');
  const clientHash = hashPassword('client123');

  const adminRes = db
    .prepare('INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run('demo@flowops.pk', 'Khuzemah (Agency Admin)', adminHash, 'admin', stamp);
  const clientRes = db
    .prepare('INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run('client@khaas.pk', 'Ayesha Siddiqui (Brand Owner)', clientHash, 'client', stamp);

  const adminId = Number(adminRes.lastInsertRowid);
  const clientId = Number(clientRes.lastInsertRowid);

  const wsStmt = db.prepare(
    'INSERT INTO workspaces (workspace_code, name, slug, owner_id, is_private, is_default, market_mode, lang_mode, agency_name, prospect_overrides_json, share_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );

  wsStmt.run(
    'WS-101',
    'FlowOps Master Demo (PK)',
    'flowops-master-demo',
    adminId,
    0,
    1,
    'pk',
    'en',
    'FlowOps Automation Studio',
    '{}',
    'flowops-demo-share',
    stamp
  );

  wsStmt.run(
    'WS-102',
    'Khaas Apparel & Bridal Salon',
    'khaas-apparel-pk',
    clientId,
    0,
    0,
    'pk',
    'ur',
    'FlowOps Studio — Khaas Edition',
    JSON.stringify({
      prospect_cod_name: 'Khaas Studio PK',
      prospect_cod_courier: 'TCS Express',
      prospect_city: 'Lahore',
      prospect_salon_name: 'Khaas Bridal Lounge DHA',
    }),
    'khaas-studio-share',
    stamp
  );

  wsStmt.run(
    'WS-103',
    'Nexus Aesthetics & Realty (USD)',
    'nexus-global-usd',
    adminId,
    0,
    0,
    'intl',
    'en',
    'Nexus AI Partners Global',
    JSON.stringify({
      prospect_clinic_name: 'Nexus Aesthetics & Dental',
      prospect_re_name: 'Nexus Prime Properties Dubai',
      prospect_re_city: 'Dubai Marina',
    }),
    'nexus-global-share',
    stamp
  );

  setSetting('active_workspace_id', '1');
}
