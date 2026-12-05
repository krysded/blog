// Comments under a post: loads approved comments from /api/comments and shows a form for a new one.
(() => {
  const box = document.getElementById('komentare');
  if (!box) return;
  const post = box.dataset.post;
  const listEl = box.querySelector('.cm-list');
  const shown = Date.now();
  const store = {
    get: (k, s = localStorage) => { try { return s.getItem(k) || ''; } catch { return ''; } },
    set: (k, v, s = localStorage) => { try { s.setItem(k, v); } catch {} },
  };
  const token = store.get('blog-admin', sessionStorage); // set by /moderace/ when logged in

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const when = iso => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const one = c => `<div class="cm-c${c.author ? ' cm-au' : ''}" id="k${c.id}">` +
    `<p class="cm-h"><b>${esc(c.name)}</b>${c.author ? ' <span class="cm-tag">[autor]</span>' : ''} <a class="meta" href="#k${c.id}">${when(c.created)}</a></p>` +
    `<p class="cm-b">${esc(c.body)}</p></div>`;

  function render(items) {
    listEl.innerHTML = items.length ? items.map(one).join('') : '<p class="meta">Zatím žádné komentáře.</p>';
    if (location.hash.startsWith('#k')) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  async function load() {
    try {
      const r = await fetch('/api/comments?post=' + encodeURIComponent(post));
      if (!r.ok) throw 0;
      render(await r.json());
    } catch {
      listEl.innerHTML = '<p class="meta">Komentáře se nepodařilo načíst.</p>';
    }
  }

  const form = document.createElement('form');
  form.className = 'cm-f';
  form.innerHTML = `
    <label>jméno <input name="name" maxlength="60" required autocomplete="nickname"></label>
    <label>komentář <textarea name="body" rows="5" maxlength="4000" required></textarea></label>
    <label class="cm-hp" aria-hidden="true">web <input name="web" tabindex="-1" autocomplete="off"></label>
    <p class="cm-row"><button type="submit">[ odeslat ]</button> <span class="cm-msg meta"></span></p>
    <p class="meta cm-note">${token ? 'Píšeš jako autor, komentář se zveřejní hned.' : 'Komentář se zobrazí po schválení. Ukládám jen jméno a text.'}</p>`;
  box.append(form);
  const msg = form.querySelector('.cm-msg');
  const field = n => form.elements[n];
  field('name').value = store.get('blog-name');

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button');
    btn.disabled = true; msg.textContent = 'odesílám…';
    try {
      const headers = { 'content-type': 'application/json' };
      if (token) headers.authorization = 'Bearer ' + token;
      const r = await fetch('/api/comments', {
        method: 'POST', headers,
        body: JSON.stringify({ post, name: field('name').value, body: field('body').value, web: field('web').value, t: shown }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'chyba ' + r.status);
      store.set('blog-name', field('name').value.trim());
      field('body').value = '';
      if (d.status === 'published') { await load(); msg.textContent = 'zveřejněno ✓'; }
      else msg.textContent = 'díky! komentář čeká na schválení ✓';
    } catch (err) {
      msg.textContent = '✗ ' + err.message;
    } finally {
      btn.disabled = false;
    }
  });

  load();
})();
