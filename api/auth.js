import {
  verifyPassword,
  createSessionToken,
  verifySessionToken,
  extractBearerToken,
  readJsonBody
} from './_utils.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const token = extractBearerToken(req);
    if (!verifySessionToken(token)) {
      return res.status(401).json({ ok: false, authenticated: false });
    }
    return res.status(200).json({ ok: true, authenticated: true });
  }

  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      if (!verifyPassword(body.password)) {
        return res.status(401).json({ ok: false, error: 'Senha incorreta.' });
      }
      const token = createSessionToken();
      return res.status(200).json({ ok: true, token });
    } catch {
      return res.status(400).json({ ok: false, error: 'Requisição inválida.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ ok: false, error: 'Método não permitido.' });
}
