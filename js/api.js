const LOCAL_STORAGE_KEY = 'gincana2026';
const SESSION_TOKEN_KEY = 'gincana_admin_token';
const LOCAL_SALT = 'gincana-lindaura-2026:';
const LOCAL_PASSWORD_HASH = 'c90931cb4027732a61507921383c4b66cc2b46b44d7a3624eacae0dfd01c0ada';

let backendMode = 'local'; // 'supabase' | 'local'
let apiAuthAvailable = false;

export function getBackendMode() {
  return backendMode;
}

export function getToken() {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function isAuthenticated() {
  return Boolean(getToken());
}

export function logout() {
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // ignore
  }
}

function saveToken(token) {
  try {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function loadLocalLog() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY));
    return Array.isArray(parsed?.log) ? parsed.log : [];
  } catch {
    return [];
  }
}

export function saveLocalLog(log) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ log }));
  } catch {
    // ignore
  }
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function parseJsonSafe(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function checkSession() {
  const token = getToken();
  if (!token) return false;

  if (token === 'local-unlocked') {
    return true;
  }

  try {
    const res = await fetch('/api/auth', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      apiAuthAvailable = true;
      return true;
    }
    if (res.status === 401) {
      logout();
      return false;
    }
  } catch {
    // static/offline fallback
  }
  return Boolean(getToken());
}

export async function login(password) {
  const clean = String(password || '').trim();
  if (!clean) {
    return { ok: false, message: 'Digite a senha da comissão.' };
  }

  // Try serverless auth first (Vercel)
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: clean })
    });

    const data = await parseJsonSafe(res);
    if (data && typeof data.ok === 'boolean') {
      apiAuthAvailable = true;
      if (data.ok && data.token) {
        saveToken(data.token);
        return { ok: true };
      }
      return { ok: false, message: data.error || 'Senha incorreta.' };
    }
  } catch {
    // Not running on Vercel / API unavailable; use local verification
  }

  const hash = await sha256Hex(LOCAL_SALT + clean);
  if (hash === LOCAL_PASSWORD_HASH) {
    saveToken('local-unlocked');
    return { ok: true };
  }
  return { ok: false, message: 'Senha incorreta.' };
}

export async function fetchScores() {
  try {
    const res = await fetch('/api/scores', { cache: 'no-store' });
    const data = await parseJsonSafe(res);
    if (res.ok && data && data.mode === 'supabase' && Array.isArray(data.log)) {
      backendMode = 'supabase';
      apiAuthAvailable = true;
      return data.log;
    }
    if (res.ok && data && data.mode === 'local') {
      backendMode = 'local';
      apiAuthAvailable = true;
      return loadLocalLog();
    }
  } catch {
    // static/offline fallback
  }

  backendMode = 'local';
  return loadLocalLog();
}

function authHeaders() {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };
}

export async function addScore(entry) {
  if (backendMode === 'supabase') {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(entry)
    });
    const data = await parseJsonSafe(res);
    if (res.status === 401) {
      logout();
      throw new Error('Sessão expirada. Entre novamente com a senha.');
    }
    if (!res.ok || !data?.entry) {
      throw new Error(data?.error || 'Falha ao salvar lançamento.');
    }
    return data.entry;
  }

  const current = loadLocalLog();
  const created = {
    ...entry,
    id: entry.id || Date.now(),
    at: entry.at || new Date().toISOString()
  };
  saveLocalLog([created, ...current]);
  return created;
}

export async function deleteScore(id) {
  if (backendMode === 'supabase') {
    const res = await fetch(`/api/scores?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    const data = await parseJsonSafe(res);
    if (res.status === 401) {
      logout();
      throw new Error('Sessão expirada. Entre novamente com a senha.');
    }
    if (!res.ok) {
      throw new Error(data?.error || 'Falha ao remover lançamento.');
    }
    return true;
  }

  const next = loadLocalLog().filter((item) => String(item.id) !== String(id));
  saveLocalLog(next);
  return true;
}

export async function importScores(log) {
  if (backendMode === 'supabase') {
    const res = await fetch('/api/scores', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ log })
    });
    const data = await parseJsonSafe(res);
    if (res.status === 401) {
      logout();
      throw new Error('Sessão expirada. Entre novamente com a senha.');
    }
    if (!res.ok) {
      throw new Error(data?.error || 'Falha ao importar backup.');
    }
    return data.log || log;
  }

  saveLocalLog(log);
  return log;
}

export async function resetScores() {
  if (backendMode === 'supabase') {
    const res = await fetch('/api/scores?reset=1', {
      method: 'DELETE',
      headers: authHeaders()
    });
    const data = await parseJsonSafe(res);
    if (res.status === 401) {
      logout();
      throw new Error('Sessão expirada. Entre novamente com a senha.');
    }
    if (!res.ok) {
      throw new Error(data?.error || 'Falha ao resetar gincana.');
    }
    return true;
  }

  saveLocalLog([]);
  return true;
}

export function isApiAuthAvailable() {
  return apiAuthAvailable;
}
