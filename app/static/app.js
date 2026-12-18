(() => {
  const view = document.body.dataset.view;
  const art = document.querySelector('article');
  const alertBox = art?.querySelector('[role=alert]');
  let servers = [];
  const say = (el, t) => { if (el) el.textContent = t; };
  const fail = (t) => say(alertBox, t);
  async function api(path, body, method = 'POST') {
    const res = await fetch(path, { method, headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin' });
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new Error(data.detail || `Errore ${res.status}`);
    return data;
  }
  const login = document.getElementById('login');
  if (login) {
    let registering = false;
    const password = login.elements.password;
    const submit = login.querySelector('.primary');
    const message = login.querySelector('[role=alert]');
    document.getElementById('switch')?.addEventListener('click', (event) => {
      registering = !registering;
      login.querySelector('h2').textContent = registering ? 'Create local account' : 'Welcome back';
      submit.textContent = registering ? 'Create account' : 'Sign in to dashboard →';
      event.currentTarget.textContent = registering ? 'Back to sign in' : 'Create local account';
      password.autocomplete = registering ? 'new-password' : 'current-password';
      message.textContent = '';
    });
    document.getElementById('show')?.addEventListener('click', (event) => {
      password.type = password.type === 'password' ? 'text' : 'password';
      event.currentTarget.textContent = password.type === 'password' ? 'Show password' : 'Hide password';
    });
    ['keydown', 'keyup'].forEach(type => password.addEventListener(type, event => {
      const caps = document.getElementById('caps');
      if (caps) caps.hidden = !event.getModifierState('CapsLock');
    }));
    login.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      message.textContent = '';
      try {
        await api(registering ? '/register' : '/login', {
          username: login.elements.username.value, password: password.value,
        });
        location.assign('/dashboard');
      } catch (error) {
        message.textContent = error.message || 'Sign in failed';
        submit.disabled = false;
      }
    });
  }
  const when = (ts) => {
    if (!ts) return '—';
    const d = Math.round((ts - Date.now() / 1000) / 60);
    if (Math.abs(d) < 1) return 'adesso';
    if (d > 0) return d < 60 ? `tra ${d}m` : `tra ${Math.round(d / 60)}h`;
    return d > -60 ? `${-d}m fa` : `${Math.round(-d / 60)}h fa`;
  };
  document.querySelectorAll('time[data-time]').forEach((el) => {
    el.textContent = new Date(Number(el.dataset.time) * 1000).toLocaleString();
  });
  function card(s) {
    const n = document.getElementById('card').content.firstElementChild.cloneNode(true);
    n.dataset.id = s.id;
    const t = n.querySelector('.title'); t.textContent = s.guild_name; t.href = `/server/${s.id}`;
    n.querySelector('.channel').textContent = '#' + s.channel_name;
    n.querySelector('.bot').textContent = s.bot_name;
    const st = n.querySelector('.state'); st.textContent = s.state; st.className = 'pill state ' + s.state;
    n.querySelector('[data-due]').textContent = when(s.eta);
    n.querySelector('.last').textContent = s.last_bump ? when(s.last_bump) : 'mai';
    n.querySelector('.next').textContent = s.last_result || 'In attesa';
    n.querySelector('.ready').textContent = s.health_status === 'ok' ? 'sano' : s.health_status;
    n.querySelector('.info').textContent = `Extra ${s.extra_min}–${s.extra_max}s`;
    n.querySelector('.result').textContent = s.health_detail || '';
    n.querySelector('.eligible').textContent = s.group_name ? `Gruppo: ${s.group_name}` : '';
    n.querySelector('[data-act=state]').setAttribute('aria-checked', s.state === 'running');
    if (s.setup_state !== 'ready') {
      const b = n.querySelector('.setup'); b.hidden = false;
      b.textContent = `Setup: ${s.setup_state} · ${s.setup_detail || 'da completare'}`;
    }
    n.querySelectorAll('[data-act]').forEach((btn) => { btn.onclick = () => act(n, btn.dataset.act); });
    return n;
  }
  async function act(n, a) {
    const id = n.dataset.id, out = n.querySelector('output');
    try {
      if (a === 'copy') { await navigator.clipboard.writeText(id); say(out, 'Copiato'); }
      else if (a === 'state') {
        const s = servers.find((x) => String(x.id) === id);
        await api(`/api/servers/${id}/state`, { state: s.state === 'running' ? 'paused' : 'running' }); load();
      } else if (a === 'bump') { await api(`/api/servers/${id}/bump`, {}); say(out, 'Bump in coda'); load(); }
      else if (a === 'health') { const d = await api(`/api/servers/${id}/health`, undefined, 'GET'); say(out, `${d.status}: ${d.detail}`); load(); }
      else if (a === 'delete') { if (!confirm('Eliminare questo server?')) return; await api(`/api/servers/${id}/delete`, {}); load(); }
      else if (a === 'setup') {
        say(out, 'Setup in corso…');
        const d = await api(`/api/servers/${id}/setup`, {});
        say(out, d.detail || d.state);
        if (d.state === 'install' && d.install_url) window.open(d.install_url, '_blank');
        load();
      } else if (a === 'queue') { await api(`/api/servers/${id}/simulation`, { queued: true }); say(out, 'In coda'); }
      else if (a === 'cycle') {
        const sw = n.querySelector('[data-act=cycle]'), on = sw.getAttribute('aria-checked') !== 'true';
        await api(`/api/servers/${id}/simulation`, { cycle: on }); sw.setAttribute('aria-checked', on);
      } else if (a === 'channel') {
        const cid = prompt('ID del nuovo canale'); if (!cid) return;
        const cn = prompt('Nome del canale') || 'bump';
        await api(`/api/servers/${id}/channel`, { channel_id: cid, channel_name: cn }); load();
      } else if (a === 'edit') { document.querySelector('dialog')?.showModal(); }
    } catch (e) { say(out, e.message); }
  }
  function draw() {
    const host = document.getElementById('cards'); if (!host) return;
    const term = (document.getElementById('search')?.value || '').toLowerCase();
    const f = document.querySelector('[data-filter][aria-pressed=true]')?.dataset.filter || 'All';
    const order = document.getElementById('order')?.value || 'Newest added';
    let list = servers.filter((s) =>
      (!term || (s.guild_name + s.channel_name + s.bot_name).toLowerCase().includes(term)) &&
      (f === 'All' || (f === 'Action required' && (s.setup_state !== 'ready' || s.health_status === 'attention'))
        || (f === 'Running' && s.state === 'running') || (f === 'Attention' && s.state === 'attention')
        || (f === 'Paused' && s.state === 'paused')));
    list.sort((a, b) => order === 'Server name' ? a.guild_name.localeCompare(b.guild_name)
      : order === 'Oldest added' ? a.id - b.id
      : order === 'Next bump' ? (a.next_bump || 0) - (b.next_bump || 0) : b.id - a.id);
    host.replaceChildren(...list.map(card));
    document.querySelectorAll('[data-filter]').forEach((b) => {
      b.querySelector('span').textContent = b.dataset.filter === 'All' ? servers.length
        : servers.filter((s) => b.dataset.filter === 'Running' ? s.state === 'running'
          : b.dataset.filter === 'Paused' ? s.state === 'paused'
          : b.dataset.filter === 'Attention' ? s.state === 'attention'
          : s.setup_state !== 'ready').length;
    });
  }
  async function load() {
    try {
      servers = await api('/api/servers', undefined, 'GET');
      draw();
      say(document.getElementById('running'), servers.filter((s) => s.state === 'running').length);
      say(document.getElementById('attention'), servers.filter((s) => s.state === 'attention').length);
      say(document.getElementById('paused'), servers.filter((s) => s.state === 'paused').length);
      const q = document.getElementById('queue');
      if (q) q.replaceChildren(...servers.filter((s) => s.state === 'running')
        .sort((a, b) => (a.next_bump || 0) - (b.next_bump || 0)).slice(0, 5)
        .map((s) => { const d = document.createElement('div'); d.className = 'line';
          d.textContent = `${s.guild_name} · ${when(s.eta)}`; return d; }));
      const sq = document.getElementById('squares');
      if (sq) {
        const used = Number(art.dataset.count || 0), total = Math.max(Number(art.dataset.slots || 1), used);
        sq.replaceChildren(...Array.from({ length: total }, (_, i) => {
          const d = document.createElement('i'); if (i < used) d.className = 'on'; return d; }));
        say(document.getElementById('usage'), `${used} di ${total} in uso`);
      }
    } catch (e) { fail(e.message); }
  }
  async function summary() {
    try {
      const d = await api('/api/summary', undefined, 'GET');
      say(document.getElementById('sum'), d.times.length);
      say(document.getElementById('confirmed'), d.times.filter((t) => t > Date.now() / 1000 - 86400).length);
      const g = document.getElementById('graph'); if (!g) return;
      const days = Array.from({ length: 7 }, (_, i) => {
        const s = Math.floor(Date.now() / 1000) - (6 - i) * 86400;
        return d.times.filter((t) => t >= s && t < s + 86400).length;
      });
      const max = Math.max(1, ...days);
      g.replaceChildren(...days.map((v) => { const b = document.createElement('i');
        b.style.height = `${Math.max(4, (v / max) * 100)}%`; b.title = String(v); return b; }));
    } catch {}
  }
  document.getElementById('acct')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, out = document.getElementById('acctOut');
    try { await api('/api/accounts', { label: f.label.value, token: f.token.value, proxy: f.proxy.value }); location.reload(); }
    catch (err) { say(out, err.message); }
  });
  const dlg = document.querySelector('dialog'); let found = null;
  document.getElementById('resolve')?.addEventListener('click', async () => {
    const f = document.getElementById('setup'), s = document.getElementById('state');
    try {
      const d = await api('/api/preview', { invite: f.invite.value }); found = d;
      document.getElementById('gname').textContent = d.guild_name;
      document.getElementById('gmembers').textContent = `${d.members} membri`;
      document.getElementById('found').hidden = false;
      say(document.getElementById('step'), 'Passo 2 di 3 · autorizza');
    } catch (err) { say(s, err.message); }
  });
  document.getElementById('provision')?.addEventListener('click', async () => {
    const f = document.getElementById('setup'), s = document.getElementById('state');
    if (!found) return say(s, 'Trova prima il server.');
    try {
      const d = await api('/api/servers', { invite: f.invite.value, guild_id: found.guild_id,
        guild_name: found.guild_name, channel_name: f.channel_name.value, bot_name: f.bot_name.value,
        group_name: f.group_name.value, extra_min: +f.extra_min.value, extra_max: +f.extra_max.value });
      const out = await api(`/api/servers/${d.id}/setup`, {});
      say(s, out.detail || out.state);
      if (out.state === 'install' || out.state === 'permissions') {
        const a = document.getElementById('authorize');
        a.href = out.install_url; a.hidden = false;
        say(document.getElementById('step'), 'Autorizza il bot, poi premi di nuovo Setup'); return;
      }
      if (out.state === 'ready') {
        say(document.getElementById('step'), 'Passo 3 di 3 · programmato');
        setTimeout(() => { dlg.close(); location.reload(); }, 1200);
      }
    } catch (err) { say(s, err.message); }
  });
  document.getElementById('cancel')?.addEventListener('click', () => dlg?.close());
  document.getElementById('logout')?.addEventListener('click', async () => {
    await api('/api/logout', {}); location.href = '/login';
  });
  const menu = document.getElementById('menu');
  const rail = document.getElementById('rail');
  const shade = document.getElementById('shade');
  function setMenu(open) {
    if (!menu || !rail || !shade) return;
    rail.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    shade.hidden = !open;
  }
  menu?.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  shade?.addEventListener('click', () => { setMenu(false); menu?.focus(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
      setMenu(false); menu.focus();
    }
  });
  document.getElementById('refresh')?.addEventListener('click', load);
  document.getElementById('search')?.addEventListener('input', draw);
  document.getElementById('order')?.addEventListener('change', draw);
  document.querySelectorAll('[data-filter]').forEach((b) => b.onclick = () => {
    document.querySelectorAll('[data-filter]').forEach((o) => o.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true'); draw();
  });
  document.getElementById('add')?.addEventListener('click', () => dlg?.showModal());
  document.querySelectorAll('[data-post]').forEach((b) => b.onclick = async () => {
    try { await api(b.dataset.post, {}); location.reload(); } catch (e) { fail(e.message); }
  });
  document.querySelectorAll('[data-pref]').forEach((b) => b.onclick = async () => {
    const f = document.getElementById('preferences'), on = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', on); f[b.dataset.pref].value = on ? '1' : '0';
    try { await api('/api/preferences', { name: f.name.value, email: f.email.value,
      extra: f.extra.value === '1', reminders: f.reminders.value === '1', slots: Number(f.slots.value) }); }
    catch (e) { fail(e.message); }
  });
  document.querySelectorAll('[data-buy]').forEach((b) => b.onclick = async () => {
    try { const d = await api('/api/billing/checkout', { slots: Number(b.dataset.buy), kind: b.dataset.kind || 'monthly' }); location.href = d.url; }
    catch (e) { fail(e.message); }
  });
  document.querySelectorAll('[data-crypto]').forEach((b) => b.onclick = async () => {
    try { const d = await api('/api/billing/crypto', { slots: Number(b.dataset.n), asset: b.dataset.crypto });
      fail(`Invia ${(d.amount_cents / 100).toFixed(2)} USD in ${d.asset.toUpperCase()} a ${d.address} · rif ${d.reference}`); }
    catch (e) { fail(e.message); }
  });
  document.getElementById('share')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/api/team/share', { username: e.target.username.value }); location.reload(); }
    catch (err) { fail(err.message); }
  });
  document.querySelectorAll('[data-remove]').forEach((b) => b.onclick = async () => {
    try { await api('/api/team/remove', { username: b.dataset.remove }); location.reload(); }
    catch (e) { fail(e.message); }
  });
  if (['dashboard', 'servers', 'server'].includes(view)) { load(); summary(); setInterval(load, 15000); }
})();
