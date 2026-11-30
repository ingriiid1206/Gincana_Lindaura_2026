import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import {
  verifyPassword,
  createSessionToken,
  verifySessionToken,
  mapRowToEntry,
  mapEntryToRow
} from '../api/_utils.js';
import authHandler from '../api/auth.js';
import scoresHandler from '../api/scores.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

test('default password matches client fallback SHA-256 hash', () => {
  const clientExpected = '7c9ee36f937d6cc9127c895ede3d309c8f94392bb621130046dbe300fa069cd9';
  const actual = crypto
    .createHash('sha256')
    .update('gincana-lindaura-2026:Lindaura@2026')
    .digest('hex');
  assert.equal(actual, clientExpected);
  assert.equal(verifyPassword('Lindaura@2026'), true);
  assert.equal(verifyPassword('senha-errada'), false);
});

test('session token creation and verification works', () => {
  const token = createSessionToken();
  assert.equal(verifySessionToken(token), true);
  assert.equal(verifySessionToken(`${token}tampered`), false);
  assert.equal(verifySessionToken('invalid'), false);
});

test('auth handler rejects wrong password and accepts valid password', async () => {
  const badRes = createMockRes();
  await authHandler({ method: 'POST', body: { password: 'wrong' }, headers: {} }, badRes);
  assert.equal(badRes.statusCode, 401);
  assert.equal(badRes.body.ok, false);

  const okRes = createMockRes();
  await authHandler({ method: 'POST', body: { password: 'Lindaura@2026' }, headers: {} }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.ok, true);
  assert.ok(okRes.body.token);

  const checkRes = createMockRes();
  await authHandler(
    { method: 'GET', headers: { authorization: `Bearer ${okRes.body.token}` } },
    checkRes
  );
  assert.equal(checkRes.statusCode, 200);
  assert.equal(checkRes.body.authenticated, true);
});

test('scores handler falls back to local mode when Supabase env vars are missing', async () => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const getRes = createMockRes();
    await scoresHandler({ method: 'GET', headers: {} }, getRes);
    assert.equal(getRes.statusCode, 200);
    assert.equal(getRes.body.mode, 'local');

    const postRes = createMockRes();
    await scoresHandler({ method: 'POST', headers: {}, body: {} }, postRes);
    assert.equal(postRes.statusCode, 503);
  } finally {
    if (oldUrl !== undefined) process.env.SUPABASE_URL = oldUrl;
    if (oldKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
  }
});

test('row mapping preserves fields accurately', () => {
  const row = {
    id: 42,
    team_id: '6A',
    category: 'bonus',
    description: 'Confecção de Bandeira (cumprida)',
    points: 100,
    note: 'Prof. Vandigelma',
    created_at: '2026-11-30T20:00:00.000Z'
  };
  const entry = mapRowToEntry(row);
  assert.deepEqual(entry, {
    id: 42,
    t: '6A',
    k: 'bonus',
    d: 'Confecção de Bandeira (cumprida)',
    v: 100,
    note: 'Prof. Vandigelma',
    at: '2026-11-30T20:00:00.000Z'
  });

  const backToRow = mapEntryToRow(entry);
  assert.deepEqual(backToRow, {
    team_id: '6A',
    category: 'bonus',
    description: 'Confecção de Bandeira (cumprida)',
    points: 100,
    note: 'Prof. Vandigelma',
    created_at: '2026-11-30T20:00:00.000Z'
  });
});
