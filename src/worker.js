// Comments API for the blog. Everything except /api/* is served straight from the static assets.
//
//   GET    /api/comments?post=/2026/slug/   approved comments of one post
//   POST   /api/comments                    new comment {post, name, body, t, web} -> waits for approval
//   GET    /api/admin/comments              pending + latest comments        (Authorization: Bearer ADMIN_TOKEN)
//   POST   /api/admin/comments/:id/approve  publish a comment                (admin)
//   DELETE /api/admin/comments/:id          delete a comment                 (admin)
//
// ADMIN_TOKEN is a secret set in the Cloudflare dashboard (Worker → Settings → Variables and Secrets).
// A comment sent with the admin token is published at once and marked as the author's.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comments (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     post TEXT NOT NULL,
     name TEXT NOT NULL,
     body TEXT NOT NULL,
     created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
     approved INTEGER NOT NULL DEFAULT 0,
     author INTEGER NOT NULL DEFAULT 0,
     ip_hash TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS comments_post ON comments (post, approved, created)`,
  `CREATE INDEX IF NOT EXISTS comments_ip ON comments (ip_hash, created)`,
];

const LIMITS = { name: 60, body: 4000, perIpPer10Min: 5, minSeconds: 3 };
const POST_PATH = /^\/\d{4}\/[a-z0-9][a-z0-9-]*\/$/;

let ready = null; // schema is created once per isolate
const init = db => (ready ??= db.batch(SCHEMA.map(s => db.prepare(s))).catch(e => { ready = null; throw e; }));

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status, error) => json({ error }, status);

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function isAdmin(req, env) {
  const token = env.ADMIN_TOKEN;
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token || !got) return false;
  // compare hashes so the comparison time does not leak the token
  const [a, b] = await Promise.all([sha256(token), sha256(got)]);
  return a === b;
}

const clean = (s, max) =>
  String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);

async function list(url, env) {
  const post = url.searchParams.get('post') || '';
  if (!POST_PATH.test(post)) return fail(400, 'neplatný článek');
  const { results } = await env.DB.prepare(
    'SELECT id, name, body, created, author FROM comments WHERE post = ? AND approved = 1 ORDER BY created, id'
  ).bind(post).all();
  return json(results);
}

async function create(req, url, env) {
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return fail(403, 'cizí původ');
  if (!(req.headers.get('content-type') || '').includes('application/json')) return fail(415, 'čekám JSON');

  let d;
  try { d = await req.json(); } catch { return fail(400, 'neplatný JSON'); }

  const admin = await isAdmin(req, env);
  // honeypot field (hidden from people) and a minimum time on the page
  if (d.web) return json({ status: 'pending' }, 202);
  if (!admin && !(Number(d.t) > 0 && Date.now() - Number(d.t) >= LIMITS.minSeconds * 1000))
    return fail(400, 'příliš rychle, zkus to znovu');

  const post = String(d.post || '');
  const name = clean(d.name, LIMITS.name).replace(/\n/g, ' ');
  const body = clean(d.body, LIMITS.body);
  if (!POST_PATH.test(post)) return fail(400, 'neplatný článek');
  if (!name) return fail(400, 'chybí jméno');
  if (body.length < 2) return fail(400, 'chybí text');

  // the post has to exist on the site
  const page = await env.ASSETS.fetch(new URL(post, url.origin));
  if (page.status !== 200) return fail(404, 'článek neexistuje');

  // rate limit per visitor; the IP is stored only as a hash that changes every day
  const day = new Date().toISOString().slice(0, 10);
  const ipHash = await sha256(`${req.headers.get('cf-connecting-ip') || ''}|${day}|${env.ADMIN_TOKEN || ''}`);
  if (!admin) {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM comments WHERE ip_hash = ? AND created > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-10 minutes')"
    ).bind(ipHash).first('n');
    if (recent >= LIMITS.perIpPer10Min) return fail(429, 'moc komentářů najednou, zkus to za chvíli');
  }

  const row = await env.DB.prepare(
    'INSERT INTO comments (post, name, body, approved, author, ip_hash) VALUES (?, ?, ?, ?, ?, ?) RETURNING id, name, body, created, author'
  ).bind(post, name, body, admin ? 1 : 0, admin ? 1 : 0, ipHash).first();

  return admin ? json({ status: 'published', comment: row }, 201) : json({ status: 'pending' }, 202);
}

async function admin(req, url, env) {
  if (!(await isAdmin(req, env))) return fail(401, 'špatný token');
  const m = url.pathname.match(/^\/api\/admin\/comments(?:\/(\d+)(\/approve)?)?$/);
  if (!m) return fail(404, 'nenalezeno');
  const [, id, approve] = m;

  if (!id && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT id, post, name, body, created, approved, author FROM comments ORDER BY approved, created DESC LIMIT 200'
    ).all();
    return json(results);
  }
  if (id && approve && req.method === 'POST') {
    const r = await env.DB.prepare('UPDATE comments SET approved = 1 WHERE id = ?').bind(id).run();
    return r.meta.changes ? json({ ok: true }) : fail(404, 'nenalezeno');
  }
  if (id && !approve && req.method === 'DELETE') {
    const r = await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(id).run();
    return r.meta.changes ? json({ ok: true }) : fail(404, 'nenalezeno');
  }
  return fail(405, 'nepovolená metoda');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      await init(env.DB);
      if (url.pathname === '/api/comments') {
        if (req.method === 'GET') return await list(url, env);
        if (req.method === 'POST') return await create(req, url, env);
        return fail(405, 'nepovolená metoda');
      }
      if (url.pathname.startsWith('/api/admin/')) return await admin(req, url, env);
      return fail(404, 'nenalezeno');
    } catch (e) {
      console.error(e);
      return fail(500, 'chyba serveru');
    }
  },
};
