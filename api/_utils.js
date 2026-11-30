import crypto from 'node:crypto';

const DEFAULT_ADMIN_PASSWORD = '@SENHAINFO84';
const DEFAULT_AUTH_SECRET = 'gincana-lindaura-2026-hmac-secret';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

export function getAdminPassword() {
  return process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
}

function getAuthSecret() {
  return process.env.AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || DEFAULT_AUTH_SECRET;
}

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

export function verifyPassword(candidate) {
  if (!candidate || typeof candidate !== 'string') return false;
  const a = sha256Buffer(candidate);
  const b = sha256Buffer(getAdminPassword());
  return crypto.timingSafeEqual(a, b);
}

function passwordFingerprint() {
  return crypto.createHash('sha256').update(getAdminPassword()).digest('hex').slice(0, 12);
}

export function createSessionToken() {
  const payload = {
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS,
    pf: passwordFingerprint()
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('hex');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (payload.role !== 'admin') return false;
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return false;
    if (payload.pf !== passwordFingerprint()) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof header !== 'string') return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export function requireAuth(req, res) {
  const token = extractBearerToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({ ok: false, error: 'Não autorizado. Faça login com a senha da comissão.' });
    return false;
  }
  return true;
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}');
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) return null;
  return { url, key };
}

export function buildSupabaseHeaders(key, extraHeaders = {}) {
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    ...extraHeaders
  };
  // Chaves modernas (sb_secret_...) não são JWT; enviá-las em Authorization: Bearer causa 401 no PostgREST.
  if (!String(key).startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export async function supabaseFetch(config, path, options = {}) {
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    method: options.method || 'GET',
    headers: buildSupabaseHeaders(config.key, options.headers || {}),
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const msg = data?.message || data?.error || `Supabase HTTP ${response.status}`;
    throw new Error(msg);
  }

  return data;
}

export function mapRowToEntry(row) {
  return {
    id: row.id,
    t: row.team_id,
    k: row.category,
    d: row.description,
    v: Number(row.points),
    ...(row.note ? { note: row.note } : {}),
    at: row.created_at
  };
}

export function mapEntryToRow(entry) {
  return {
    team_id: String(entry.t || '').trim(),
    category: String(entry.k || '').trim(),
    description: String(entry.d || '').trim().slice(0, 200),
    points: Number(entry.v),
    note: entry.note ? String(entry.note).trim().slice(0, 120) : null,
    ...(entry.at ? { created_at: entry.at } : {})
  };
}
