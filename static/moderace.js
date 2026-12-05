// Moderation page: log in with ADMIN_TOKEN, then approve or delete comments.
// The token is kept in sessionStorage for this tab only; while it is there, comments you write are published as the author.
(() => {
  const root = document.querySelector('.mod');
  if (!root) return;
  const login = root.querySelector('.mod-login');
  const msg = login.querySelector('.cm-msg');
  const listEl = root.querySelector('.mod-list');
  const KEY = 'blog-admin';
  const ss = {
    get: () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } },
    set: v => { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch {} },
  };
  let token = ss.get();

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const when = iso => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  async function api(path, method = 'GET') {
    const r = await fetch('/api/admin/comments' + path, { method, headers: { authorization: 'Bearer ' + token } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { token = ''; ss.set(''); show(); throw new Error('špatný token'); }
    if (!r.ok) throw new Error(d.error || 'chyba ' + r.status);
    return d;
  }

  const row = c => `<div class="cm-c${c.approved ? '' : ' wait'}" data-id="${c.id}">
    <p class="cm-h"><b>${esc(c.name)}</b>${c.author ? ' <span class="cm-tag">[autor]</span>' : ''}
      <span class="meta">${when(c.created)} · <a href="${esc(c.post)}#k${c.id}">${esc(c.post)}</a></span></p>
    <p class="cm-b">${esc(c.body)}</p>
    <p class="acts">${c.approved ? '' : '<button data-a="approve">[ schválit ]</button>'}<button class="del" data-a="delete">[ smazat ]</button></p>
  </div>`;

  async function load() {
    listEl.innerHTML = '<p class="meta">načítám…</p>';
    try {
      const items = await api('');
      const wait = items.filter(c => !c.approved), done = items.filter(c => c.approved);
      listEl.innerHTML =
        `<h2>čeká na schválení (${wait.length})</h2>` + (wait.map(row).join('') || '<p class="meta">nic</p>') +
        `<h2>zveřejněné</h2>` + (done.map(row).join('') || '<p class="meta">nic</p>') +
        '<p class="meta end"><button class="out">[ odhlásit ]</button></p>';
    } catch (e) {
      listEl.innerHTML = `<p class="meta">✗ ${esc(e.message)}</p>`;
    }
  }

  function show() {
    login.hidden = !!token;
    if (!token) listEl.innerHTML = '';
  }

  login.addEventListener('submit', async e => {
    e.preventDefault();
    token = login.elements.token.value.trim();
    msg.textContent = '';
    try { await api(''); } catch (err) { msg.textContent = '✗ ' + err.message; return; }
    ss.set(token);
    login.reset();
    show();
    load();
  });

  listEl.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('out')) { token = ''; ss.set(''); show(); return; }
    const id = b.closest('[data-id]').dataset.id;
    if (b.dataset.a === 'delete' && !confirm('Smazat komentář #' + id + '?')) return;
    b.disabled = true;
    try {
      await api('/' + id + (b.dataset.a === 'approve' ? '/approve' : ''), b.dataset.a === 'approve' ? 'POST' : 'DELETE');
      load();
    } catch (err) {
      b.disabled = false;
      alert(err.message);
    }
  });

  show();
  if (token) load();
})();
