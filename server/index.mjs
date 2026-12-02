// server/index.mjs
// Zero-dependency Node API: scene JSON CRUD under data/scenes + static hosting of the built app (dist/).
import http from 'node:http';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(ROOT, 'data', 'scenes'));
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT ?? process.env.API_PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const MAX_BODY = 5 * 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...extra });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
function isSceneDoc(d) {
  if (!d || typeof d !== 'object' || d.version !== 1) return false;
  if (typeof d.id !== 'string' || !ID_RE.test(d.id) || typeof d.name !== 'string' || d.name.length > 200) return false;
  for (const k of ['rooms', 'props', 'cameras', 'lights', 'shots']) if (!Array.isArray(d[k]) || d[k].length > 5000) return false;
  const s = d.settings;
  return !!s && isNum(s.houseKelvin) && isNum(s.practicalKelvin) && isNum(s.wallHeight) && isNum(s.snap);
}

const fileFor = (id) => path.join(DATA_DIR, `${id}.json`);

async function listScenes() {
  await mkdir(DATA_DIR, { recursive: true });
  const out = [];
  for (const f of await readdir(DATA_DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      const doc = JSON.parse(await readFile(path.join(DATA_DIR, f), 'utf8'));
      if (isSceneDoc(doc)) out.push({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt });
    } catch {
      /* skip unreadable files */
    }
  }
  return out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', 'scenes', id?]
  if (parts[1] === 'health' && req.method === 'GET') return send(res, 200, { ok: true });
  if (parts[1] !== 'scenes' || parts.length > 3) return send(res, 404, { error: 'Not found' });

  if (parts.length === 2) {
    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' }, undefined, { Allow: 'GET' });
    return send(res, 200, await listScenes());
  }

  const id = parts[2];
  if (!ID_RE.test(id)) return send(res, 400, { error: 'Invalid id' });

  if (req.method === 'GET') {
    try {
      return send(res, 200, await readFile(fileFor(id), 'utf8'));
    } catch {
      return send(res, 404, { error: 'Not found' });
    }
  }
  if (req.method === 'PUT') {
    if (!String(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Expected application/json' });
    let doc;
    try {
      doc = JSON.parse(await readBody(req));
    } catch (e) {
      return send(res, e?.status ?? 400, { error: e?.status === 413 ? 'Payload too large' : 'Invalid JSON' });
    }
    if (!isSceneDoc(doc) || doc.id !== id) return send(res, 422, { error: 'Invalid scene document' });
    doc.updatedAt = new Date().toISOString();
    await mkdir(DATA_DIR, { recursive: true });
    const tmp = `${fileFor(id)}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(doc, null, 2), 'utf8');
    await rename(tmp, fileFor(id)); // atomic replace
    return send(res, 200, { id: doc.id, name: doc.name, updatedAt: doc.updatedAt });
  }
  if (req.method === 'DELETE') {
    try {
      await unlink(fileFor(id));
      return send(res, 204, '');
    } catch {
      return send(res, 404, { error: 'Not found' });
    }
  }
  return send(res, 405, { error: 'Method not allowed' }, undefined, { Allow: 'GET, PUT, DELETE' });
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, { error: 'Bad path' });
  }
  const file = path.resolve(DIST, `.${path.posix.normalize(rel)}`);
  if (file !== DIST && !file.startsWith(DIST + path.sep)) return send(res, 403, { error: 'Forbidden' });
  let target = file;
  try {
    const s = await stat(target);
    if (s.isDirectory()) target = path.join(target, 'index.html');
  } catch {
    target = path.join(DIST, 'index.html'); // SPA fallback
  }
  try {
    const body = await readFile(target);
    const ext = path.extname(target);
    const cache = target.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': cache, ...SECURITY_HEADERS });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    send(res, 404, 'Build not found. Run `npm run build` or use `npm run dev`.', 'text/plain; charset=utf-8');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return await serveStatic(req, res, url);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: 'Internal error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[ugc-blocking-studio] API on http://${HOST}:${PORT}  (data: ${path.relative(ROOT, DATA_DIR)})`);
});
