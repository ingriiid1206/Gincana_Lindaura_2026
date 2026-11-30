import {
  getSupabaseConfig,
  supabaseFetch,
  requireAuth,
  readJsonBody,
  mapRowToEntry,
  mapEntryToRow
} from './_utils.js';

const VALID_TEAMS = new Set(['6A', '6B', '7A', '7B', '8A', '8B', '9A', '9B']);
const VALID_CATS = new Set(['bonus', 'perg', 'voz', 'jogos', 'circ', 'pun']);

function validateEntry(entry) {
  if (!entry || typeof entry !== 'object') return 'Dados inválidos.';
  if (!VALID_TEAMS.has(entry.t)) return 'Turma inválida.';
  if (!VALID_CATS.has(entry.k)) return 'Categoria inválida.';
  if (typeof entry.d !== 'string' || !entry.d.trim()) return 'Descrição obrigatória.';
  if (typeof entry.v !== 'number' || Number.isNaN(entry.v)) return 'Pontuação inválida.';
  return null;
}

function getQueryParam(req, name) {
  if (req.query && req.query[name] !== undefined) {
    return req.query[name];
  }
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams.get(name);
}

export default async function handler(req, res) {
  const supabase = getSupabaseConfig();

  if (!supabase) {
    if (req.method === 'GET') {
      return res.status(200).json({ mode: 'local', log: [] });
    }
    return res.status(503).json({
      ok: false,
      error: 'Banco de dados Supabase não configurado neste deploy.'
    });
  }

  try {
    if (req.method === 'GET') {
      const rows = await supabaseFetch(
        supabase,
        'score_logs?select=id,team_id,category,description,points,note,created_at&order=created_at.desc,id.desc'
      );
      return res.status(200).json({
        mode: 'supabase',
        log: Array.isArray(rows) ? rows.map(mapRowToEntry) : []
      });
    }

    if (req.method === 'POST') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req);
      const errMsg = validateEntry(body);
      if (errMsg) {
        return res.status(400).json({ ok: false, error: errMsg });
      }

      const inserted = await supabaseFetch(supabase, 'score_logs', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: mapEntryToRow(body)
      });

      const row = Array.isArray(inserted) ? inserted[0] : inserted;
      return res.status(201).json({ ok: true, entry: mapRowToEntry(row) });
    }

    if (req.method === 'PUT') {
      if (!requireAuth(req, res)) return;
      const body = await readJsonBody(req);
      if (!Array.isArray(body.log)) {
        return res.status(400).json({ ok: false, error: 'Formato de backup inválido.' });
      }

      for (const item of body.log) {
        const errMsg = validateEntry(item);
        if (errMsg) {
          return res.status(400).json({ ok: false, error: `Item inválido no backup: ${errMsg}` });
        }
      }

      await supabaseFetch(supabase, 'score_logs?id=gt.0', { method: 'DELETE' });

      if (body.log.length === 0) {
        return res.status(200).json({ ok: true, log: [] });
      }

      const rowsToInsert = body.log.map(mapEntryToRow);
      const inserted = await supabaseFetch(supabase, 'score_logs', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: rowsToInsert
      });

      const sorted = Array.isArray(inserted)
        ? inserted.map(mapRowToEntry).sort((a, b) => new Date(b.at) - new Date(a.at))
        : [];
      return res.status(200).json({ ok: true, log: sorted });
    }

    if (req.method === 'DELETE') {
      if (!requireAuth(req, res)) return;
      const reset = getQueryParam(req, 'reset');
      const id = getQueryParam(req, 'id');

      if (reset === '1') {
        await supabaseFetch(supabase, 'score_logs?id=gt.0', { method: 'DELETE' });
        return res.status(200).json({ ok: true });
      }

      if (!id || !/^\d+$/.test(String(id))) {
        return res.status(400).json({ ok: false, error: 'ID inválido para exclusão.' });
      }

      await supabaseFetch(supabase, `score_logs?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Erro interno no servidor.' });
  }
}
