'use strict';
(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const left = at => { const ms = Math.max(0, at - Date.now()), m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000); return ms ? m + ':' + String(s).padStart(2, '0') : 'a moment'; };
  const say = m => (typeof toast === 'function' ? toast(m) : alert(m));
  const scopes = {}, shown = new Map(); // the customer's toggle per server; what is on screen (to redraw after a toggle)
  const scopeOf = (v, w) => scopes[v.id] || (w.bot?.scope === 'join' ? 'join' : 'full');

  // Icons drawn for this step (inline SVG, coloured by CSS).
  const svg = (cls, body, box = '0 0 24 24') => '<svg class="jn-ic ' + cls + '" viewBox="' + box + '" aria-hidden="true" focusable="false">' + body + '</svg>';
  const IC = {
    bolt: svg('jn-ic-bolt', '<path d="M13.6 2.3 5.2 13.1a.7.7 0 0 0 .55 1.13h4.9l-1.2 6.9a.45.45 0 0 0 .8.35l8.5-10.9a.7.7 0 0 0-.55-1.13h-4.95l1.15-6.8a.45.45 0 0 0-.8-.35Z" fill="currentColor"/>'),
    lock: svg('jn-ic-lock', '<rect x="4.5" y="10.5" width="15" height="10" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="15" r="1.4" fill="currentColor"/><path d="M12 16v1.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    shield: svg('jn-ic-shield', '<path d="M12 2.8 5 5.6v5.6c0 4.4 2.9 8.1 7 9.9 4.1-1.8 7-5.5 7-9.9V5.6l-7-2.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m8.9 12.1 2.2 2.2 4.1-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    team: svg('jn-ic-team', '<circle cx="9" cy="8.4" r="3.1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.2 19c.5-3.2 2.9-5.1 5.8-5.1s5.3 1.9 5.8 5.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="17" cy="9.4" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.6 14.1c2.3.1 3.9 1.6 4.3 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    check: svg('jn-ic-check', '<circle cx="12" cy="12" r="9.2" fill="currentColor" opacity=".16"/><path d="m7.8 12.3 2.8 2.8 5.6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
    out: svg('jn-ic-out', '<path d="M9 5h10v10M19 5 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    clock: svg('jn-ic-clock', '<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.4V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
  };
  const PERMS = {
    full: {ask: 'Administrator', does: ['Adds your bump accounts to the server', 'Creates one role, “Bumpy accounts”, and gives it to them', 'Lets that role use your bump channel, even a private one', 'Keeps one invite link, so a removed account can come back'],
      note: 'Why Administrator? A bot cannot see or open a private channel without it. Bumpy’s bot does not post, bump or moderate, and it changes nothing else in your server.'},
    join: {ask: 'Create Invite', does: ['Adds your bump accounts to the server', 'Nothing else'],
      note: 'Create Invite is the one permission Discord requires before a bot may add members. You give the accounts access to your bump channel yourself afterwards; Bumpy shows you how.'},
  };
  function botCard(v, w, {heading = true} = {}) {
    const scope = scopeOf(v, w), p = PERMS[scope], url = w.bot?.urls?.[scope] || '', id = esc(v.id);
    const tab = (key, title, hint) => '<button type="button" role="radio" aria-checked="' + (scope === key) + '" class="jn-tab' + (scope === key ? ' on' : '') + '" data-jn-scope="' + key + '" data-jn-server="' + id + '"><b>' + title + '</b><small>' + hint + '</small></button>';
    return (heading ? '<span class="jn-rec">Recommended</span><div class="jn-top"><span class="jn-tile">' + IC.bolt + '</span><div><strong class="jn-title">Use the Bumpy bot</strong><em class="jn-speed">' + IC.bolt + 'Instant setup</em></div></div>'
        + '<p class="jn-lead">Add Bumpy’s bot to your server and it adds your bump accounts right away. No invite link, no waiting.</p>' : '')
      + '<div class="jn-toggle" role="radiogroup" aria-label="What the bot does">' + tab('full', 'Full setup', 'Recommended · accounts + channel access') + tab('join', 'Only add accounts', 'Smallest permission') + '</div>'
      + '<div class="jn-perms"><div class="jn-ask">' + IC.shield + '<span>Discord will ask for</span><b>' + p.ask + '</b></div><ul>' + p.does.map(d => '<li>' + IC.check + '<span>' + d + '</span></li>').join('') + '</ul><p>' + p.note + '</p></div>'
      + '<a class="jn-go" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" data-jn-add="' + id + '" data-jn-scope-now="' + scope + '">' + IC.bolt + '<span>' + (w.bot?.present ? 'Add Bumpy bot again' : 'Add Bumpy bot') + '</span>' + IC.out + '</a>'
      + '<p class="jn-safe">' + IC.lock + '<span>Only used for setup. You can remove the bot from your server as soon as setup is done.</span></p>';
  }

  const helpLink='<a class="button secondary small" href="https://discord.gg/7ZsnHAt8jt" target="_blank" rel="noopener noreferrer">Discord support ↗</a>';
  window.setupNotice=function(v,w){
    const repair=w.bot?.reason==='repair', accounts=w.stage==='account_attention',stock=w.stage==='restocking';
    const title=stock?'Waiting for accounts':repair?'Support is working on this':accounts?'Account check needed':w.bot?.reason==='authorization'?'Account authorization needed':'Setup needs attention';
    const detail=stock?'Your setup is saved. Bumpy will continue automatically when accounts are available. If you’re on a paid plan, billing continues. Ask support about an extension.':
      accounts?(w.own?'Complete any pending verification in Discord for your own accounts, then run Health check on the dashboard.':'A Bumpy account failed its check. Contact support for a replacement. You do not need to change channel permissions.'):
      w.bot?.problem||'Contact support to review your setup.';
    const ref=String(v.id||'').slice(0,8);
    return '<div class="setup-notice" role="status"><div class="sn-top"><strong>'+esc(title)+'</strong>'+(stock&&w.position?'<span>Queue #'+Number(w.position)+'</span>':'')+'</div><p>'+esc(detail)+'</p>'+
      (ref?'<small>Setup reference · '+esc(ref)+'</small>':'')+
      '<div class="actions"><button type="button" class="secondary small" data-setup-refresh>Refresh status</button>'+helpLink+'</div></div>';
  };
  window.joinStep = function (v, w) {
    shown.set(v.id, {v, w});
    const id = esc(v.id);
    // add_bot
    if(!w.bot?.urls?.join)return window.setupNotice(v,w);
    const problem = w.bot?.problem || '';
    return '<div class="jn-window jn-waiting" data-jn-window="' + id + '" role="group" aria-label="Add the Bumpy bot">'
      + '<div class="jn-status" role="status"><div class="jn-pulse" aria-hidden="true"><i></i><i></i><span>' + IC.bolt + '</span></div><div><strong>' + (problem ? 'Bumpy’s bot needs one more thing' : 'Waiting for Bumpy’s bot') + '</strong>'
      + '<p>' + (problem ? esc(problem) : 'Choose the access you want to grant, then add Bumpy to this server in Discord. Setup continues automatically when the bot joins.') + '</p></div></div>'
      + '<div class="jn-card jn-bot jn-flat">' + botCard(v, w, {heading: false}) + '</div>'
      + '</div>';
  };
  window.joinOffer = () => '';
  const refresh = async () => { if (typeof window.onJoinStep === 'function') await window.onJoinStep(); };
  let returningFromDiscord=false;
  function checkReturn(){
    if(!returningFromDiscord||document.hidden||document.querySelector('dialog[open]'))return;
    returningFromDiscord=false;
    if(document.querySelector('[data-jn-window]'))refresh().catch(()=>say('Could not refresh setup. Please try again.'));
  }
  document.addEventListener('visibilitychange',checkReturn);
  window.addEventListener('focus',checkReturn);
  document.addEventListener('click', e => {
    const reload=e.target.closest?.('[data-setup-refresh]');
    if(reload){
      e.preventDefault();e.stopPropagation();reload.disabled=true;reload.textContent='Refreshing…';
      refresh().catch(()=>say('Could not refresh setup. Please try again.')).finally(()=>{reload.disabled=false;reload.textContent='Refresh status';});
      return;
    }
    const tab = e.target.closest?.('[data-jn-scope]');
    if (tab) {
      e.preventDefault(); e.stopPropagation();
      const id = tab.dataset.jnServer, cur = shown.get(id), win = tab.closest('.jn-window');
      if (!cur || !win || scopes[id] === tab.dataset.jnScope) return;
      scopes[id] = tab.dataset.jnScope;
      const box = document.createElement('div'); box.innerHTML = window.joinStep(cur.v, cur.w);
      const next = box.firstElementChild; next.classList.add('jn-still'); win.replaceWith(next);
      next.querySelector('[data-jn-scope="' + scopes[id] + '"]')?.focus();
      return;
    }
    const add = e.target.closest?.('[data-jn-add]');
    if (add) {
      // The link opens Discord in a new tab; meanwhile remember the choice so this page waits for the bot.
      e.stopPropagation();
      if (!add.getAttribute('href')) { e.preventDefault(); say('The bot link is not ready yet. Refresh the page and try again.'); return; }
      returningFromDiscord=true;
      api('/api/servers/' + encodeURIComponent(add.dataset.jnAdd) + '/join-method', 'POST', {method: 'bot', scope: add.dataset.jnScopeNow}).then(refresh, err=>say(err.message||'Could not save your bot settings. Refresh and try again.')).catch(()=>say('Settings saved. Refresh to check setup.'));
    }
  }, true);
})();
