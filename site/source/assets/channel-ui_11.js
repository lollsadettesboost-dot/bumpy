'use strict';
// The bump channel step, shared by the setup page and the dashboard:
//   detecting      → a radar while Bumpy looks for the channel
//   channel_found  → "Auto-detected bump channel #name": Yes, use it / No, it's another channel (+ countdown)
//   channel        → type or pick the channel, with likely channels as one-tap choices
// Pages render it with channelStep(server, setup) and define window.onChannelStep(kind) to refresh afterwards.
(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  const left = at => { const ms = Math.max(0, at - Date.now()), m = Math.floor(ms / 60000), s = Math.floor(ms % 60000 / 1000); return ms ? m + ':' + String(s).padStart(2, '0') : 'a moment'; };
  const LEVEL = {high: 'Strong match', medium: 'Good match', low: 'Best guess'};
  const chips = (id, list, label) => list.length ? '<div class="ch-others"><span>' + label + '</span>' + list.slice(0, 4).map(c =>
    '<button type="button" class="ch-chip" data-ch-pick="' + esc(id) + '" data-ch-channel="' + esc(c.id) + '"><b>#</b>' + esc(c.name) + (c.count ? '<small>' + c.count + '</small>' : '') + '</button>').join('') + '</div>' : '';

  window.channelStep = function (v, w) {
    const bot = esc(w.suggestion?.bot || (v.bumper_mode === 'custom' ? 'the bump bot' : 'DISBOARD'));
    if (w.stage === 'detecting') return '<div class="ch-window ch-scanning" role="status"><div class="ch-radar" aria-hidden="true"><i></i><i></i><i></i><span></span></div>'
      + '<div><strong>Looking for your bump channel…</strong><p>Checking where ' + bot + ' posts in your server. This takes a few seconds.</p></div></div>';
    if (w.stage === 'channel_found') {
      const g = w.suggestion, why = g.count ? 'Found <b>' + g.count + '</b> ' + bot + ' message' + (g.count === 1 ? '' : 's') + ' here' + (g.last_seen ? ' · latest ' + ago(g.last_seen) : '') : 'Its name looks like a bump channel';
      return '<div class="ch-window ch-found ch-' + esc(g.confidence || 'low') + '" role="group" aria-label="Detected bump channel"><div class="ch-shine" aria-hidden="true"></div>'
        + '<div class="ch-head"><span class="ch-spark" aria-hidden="true">✦</span><span>Auto-detected bump channel</span><span class="ch-level">' + (LEVEL[g.confidence] || LEVEL.low) + '</span></div>'
        + '<div class="ch-pill"><span class="ch-hash">#</span><strong>' + esc(g.name) + '</strong></div>'
        + '<p class="ch-why">' + why + '. Is this where Bumpy should bump?</p>'
        + '<div class="ch-actions"><button type="button" class="primary" data-ch-accept="' + esc(v.id) + '">✓ Yes, use #' + esc(g.name) + '</button><button type="button" class="secondary" data-ch-reject="' + esc(v.id) + '">No, it’s another channel</button></div>'
        + (w.auto_at ? '<p class="ch-auto"><span class="ch-ring" aria-hidden="true"></span>No answer? Bumpy uses #' + esc(g.name) + ' in <span data-ch-countdown="' + Number(w.auto_at) + '">' + left(w.auto_at) + '</span>.</p>' : '')
        + chips(v.id, w.candidates || [], 'Or pick another:') + '</div>';
    }
    return '<div class="ch-window ch-manual"><div class="ch-head"><span class="ch-spark" aria-hidden="true">#</span><span>' + (w.rejected ? 'Which channel is it?' : 'Choose your bump channel') + '</span></div>'
      + '<p class="ch-why">' + (w.rejected ? 'No problem. Pick it below, or paste the channel’s link or ID.' : 'Bumpy couldn’t spot it automatically. Paste the channel’s link or ID.') + '</p>'
      + chips(v.id, w.candidates || [], 'Maybe one of these:')
      + '<div class="ch-input"><input data-ch-input="' + esc(v.id) + '" maxlength="120" placeholder="Channel link or ID" autocomplete="off" aria-label="Bump channel link or ID"><button type="button" class="primary" data-ch-save="' + esc(v.id) + '">Save &amp; check</button></div>'
      + '<details class="ch-help"><summary>How do I get the channel link?</summary><ol><li>In Discord, right-click your bump channel.</li><li>Choose <strong>Copy Link</strong> (or <strong>Copy Channel ID</strong> with Developer Mode on).</li><li>Paste it here. Bumpy checks the accounts can use it, then starts.</li></ol></details></div>';
  };

  // Countdowns tick every second without re-rendering the page.
  setInterval(() => document.querySelectorAll('[data-ch-countdown]').forEach(el => { el.textContent = left(Number(el.dataset.chCountdown)); }), 1000);

  const parse = v => { const m = String(v).trim().match(/channels\/\d+\/(\d{15,22})/); return m ? m[1] : String(v).trim(); };
  const say = m => (typeof toast === 'function' ? toast(m) : alert(m));
  let working = false;
  async function act(b) {
    const win = b.closest('.ch-window'), id = b.dataset.chAccept || b.dataset.chReject || b.dataset.chPick || b.dataset.chSave;
    let kind, body, url = '/api/servers/' + encodeURIComponent(id);
    if (b.dataset.chAccept) { kind = 'accept'; url += '/channel-suggestion'; body = {action: 'accept'}; }
    else if (b.dataset.chReject) { kind = 'reject'; url += '/channel-suggestion'; body = {action: 'reject'}; }
    else {
      const input = win?.querySelector('[data-ch-input]'), channel = b.dataset.chPick ? b.dataset.chChannel : parse(input?.value || '');
      if (!/^\d{15,22}$/.test(channel)) { input?.classList.remove('ch-shake'); void input?.offsetWidth; input?.classList.add('ch-shake'); input?.focus(); say('Paste the channel link or ID from Discord.'); return; }
      kind = 'save'; url += '/channel'; body = {channel_id: channel};
    }
    working = true; b.classList.add('ch-busy'); b.disabled = true;
    win?.classList.add(kind === 'reject' ? 'ch-leaving' : 'ch-accepted');
    try {
      await api(url, 'POST', body);
      if (kind !== 'reject') say('Checking the channel now…');
      await new Promise(r => setTimeout(r, kind === 'reject' ? 180 : 420)); // let the animation finish
      if (typeof window.onChannelStep === 'function') await window.onChannelStep(kind);
    } catch (e) { win?.classList.remove('ch-accepted', 'ch-leaving'); say(e.message || 'That did not work. Please try again.'); }
    finally { working = false; b.classList.remove('ch-busy'); b.disabled = false; }
  }
  // Capture phase: the page's own button handlers never see these clicks.
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-ch-accept],[data-ch-reject],[data-ch-pick],[data-ch-save]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (!working) act(b);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches?.('[data-ch-input]')) return;
    e.preventDefault(); e.stopPropagation();
    const b = e.target.closest('.ch-window')?.querySelector('[data-ch-save]');
    if (b && !working) act(b);
  }, true);
})();
