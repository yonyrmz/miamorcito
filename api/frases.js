// Serverless Function: lee y guarda frases.json en GitHub.
// GET  -> devuelve el JSON actual
// POST -> guarda el JSON (requiere PIN en el body y GITHUB_TOKEN + GITHUB_REPO en env)

const PIN = process.env.EDITOR_PIN || '2024';
const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPO; // owner/repo
const PATH = 'frases.json';
const BRANCH = 'main';

const ghHeaders = () => ({
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28'
});

async function readFromGitHub() {
  if (!TOKEN || !REPO) return null;
  const res = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${PATH}?ref=${BRANCH}`,
    { headers: ghHeaders() }
  );
  if (!res.ok) return null;
  const data = await res.json();
  return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'));
}

async function writeToGitHub(data) {
  const content = JSON.stringify(data, null, 2);
  let sha = null;
  const current = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${PATH}?ref=${BRANCH}`,
    { headers: ghHeaders() }
  );
  if (current.ok) sha = (await current.json()).sha;

  const body = {
    message: `Actualizar frases (${new Date().toISOString()})`,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: BRANCH
  };
  if (sha) body.sha = sha;

  const res = await fetch(
    `https://api.github.com/repos/${REPO}/contents/${PATH}`,
    { method: 'PUT', headers: { ...ghHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  );
  if (!res.ok) throw new Error('GitHub PUT ' + res.status + ' ' + (await res.text()).slice(0, 200));
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    const data = await readFromGitHub();
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(data || { titulo: 'Para mi eterna Señorita', dias: [] });
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || body.pin !== PIN) return res.status(401).json({ error: 'PIN incorrecto' });
    if (!TOKEN || !REPO) return res.status(500).json({ error: 'Falta configurar GITHUB_TOKEN / GITHUB_REPO' });
    if (!body.datos || !Array.isArray(body.datos.dias)) return res.status(400).json({ error: 'Formato inválido' });
    try {
      await writeToGitHub(body.datos);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  return res.status(405).json({ error: 'Método no permitido' });
}
