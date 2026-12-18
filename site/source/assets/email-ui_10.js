'use strict';
// "Confirm your email", shared by the dashboard and the order page.
//   EmailGate.check(user, onDone)   shows the required screen when user.email.required (it cannot be closed)
//   EmailGate.open(user, onDone)    the same screen, optional (a Cancel button): from Settings or the banner
// Step 1: the address (pre-filled from Discord). A Discord-verified address confirms in one click.
// Step 2: a 6-digit code sent to any other address.
(() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  let box = null, state = null, timer = null;
  const MAIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function close() { clearInterval(timer); timer = null; box?.remove(); box = null; state = null; document.body.classList.remove('em-open'); }
  function draw() {
    if (!box || !state) return;
    const {user, step, email, error, busy, required, resendAt} = state, v = user.email || {};
    const verifiedHint = v.suggest && v.suggest_verified ? 'This is the email on your Discord account.' : '';
    let body;
    if (step === 'done') body = '<div class="em-done"><span class="em-badge ok">' + CHECK + '</span><h2 id="em-title">Email confirmed</h2><p>We’ll send receipts, renewal reminders and setup updates to <strong>' + esc(email) + '</strong>.</p></div>';
    else if (step === 'code') {
      const wait = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      body = '<span class="em-badge">' + MAIL + '</span><h2 id="em-title">Check your inbox</h2><p>We sent a 6-digit code to <strong>' + esc(email) + '</strong>. It works for 10 minutes.</p>'
        + '<form data-em-code novalidate><label class="em-label" for="em-code">Code</label><input id="em-code" class="em-input em-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="······" aria-describedby="em-error" ' + (busy ? 'disabled' : '') + '>'
        + '<p class="em-error" id="em-error" role="alert">' + esc(error || '') + '</p>'
        + '<button class="em-go" ' + (busy ? 'disabled' : '') + '>' + (busy ? 'Checking…' : 'Confirm email') + '</button></form>'
        + '<p class="em-small">Didn’t get it? Check spam, or ' + (wait ? '<span data-em-wait>ask for a new code in ' + wait + 's</span>' : '<button type="button" class="em-link" data-em-resend>send a new code</button>') + ' · <button type="button" class="em-link" data-em-change>use a different email</button></p>';
    } else if (v.sending === false && !(v.suggest && v.suggest_verified)) {
      body = '<h2 id="em-title">Email verification is unavailable</h2><p>You can continue without changing your email. Try again later in dashboard Settings.</p>';
    } else body = '<span class="em-badge">' + MAIL + '</span><h2 id="em-title">' + (required ? 'Confirm your email' : v.confirmed ? 'Change your email' : 'Add your email') + '</h2>'
        + '<p>We’ll send receipts, renewal reminders and setup updates here. No spam.</p>'
        + '<form data-em-email novalidate><label class="em-label" for="em-email">Email</label><input id="em-email" class="em-input" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" value="' + esc(email) + '" aria-describedby="em-hint em-error" ' + (busy ? 'disabled' : '') + '>'
        + '<p class="em-hint" id="em-hint">' + esc(verifiedHint) + '</p><p class="em-error" id="em-error" role="alert">' + esc(error || '') + '</p>'
        + '<button class="em-go" ' + (busy ? 'disabled' : '') + '>' + (busy ? 'One moment…' : v.suggest && v.suggest_verified && email.trim().toLowerCase() === v.suggest ? 'Confirm' : 'Send code') + '</button></form>';
    const foot = step === 'done' ? '' : required ? '<p class="em-foot">Signed in as <strong>' + esc(user.display_name || user.username) + '</strong>. Wrong account? <button type="button" class="em-link" data-em-signout>Sign out</button></p>' : '<p class="em-foot"><button type="button" class="em-link" data-em-cancel>Not now</button></p>';
    box.querySelector('.em-card').innerHTML = body + foot;
    const input = box.querySelector('.em-input'); if (input && !busy) input.focus();
  }
  function show(user, onDone, required) {
    if (box && state?.required && !required) return;
    close();
    state = {user, onDone, required, step: user.email?.pending ? 'code' : 'email', email: user.email?.pending?.email || user.email?.email || user.email?.suggest || '', resendAt: user.email?.pending?.resend_at || 0, error: '', busy: false};
    box = document.createElement('div');
    box.className = 'em-overlay'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'em-title');
    box.innerHTML = '<div class="em-card"></div>';
    document.body.appendChild(box); document.body.classList.add('em-open');
    draw();
    timer = setInterval(() => { if (state?.step === 'code') { const w = box?.querySelector('[data-em-wait]'); if (w) { const s = Math.ceil((state.resendAt - Date.now()) / 1000); if (s <= 0) draw(); else w.textContent = 'ask for a new code in ' + s + 's'; } } }, 1000);
  }
  async function sendEmail(email) {
    state.busy = true; state.error = ''; draw();
    try {
      const r = await api('/api/me/email', 'POST', {email});
      state.user.email = r.view || state.user.email;
      if (r.confirmed) return finish(r.email);
      state.step = 'code'; state.email = r.email; state.resendAt = r.resend_at || Date.now() + 60000;
    } catch (e) { state.error = e.message || 'That didn’t work. Please try again.'; }
    state.busy = false; draw();
  }
  async function sendCode(code) {
    state.busy = true; state.error = ''; draw();
    try { const r = await api('/api/me/email/verify', 'POST', {code}); state.user.email = r.view || state.user.email; return finish(r.email); }
    catch (e) { state.error = e.message || 'That didn’t work. Please try again.'; state.busy = false; draw(); }
  }
  function finish(email) {
    const done = state.onDone; state.step = 'done'; state.email = email; state.busy = false; draw();
    setTimeout(async () => { close(); try { await done?.(); } catch {} }, 1300);
  }
  document.addEventListener('submit', e => {
    if (!box?.contains(e.target)) return;
    e.preventDefault();
    if (state?.busy) return;
    if (e.target.matches('[data-em-email]')) { const v = e.target.querySelector('input').value.trim(); state.email = v; if (!/^\S+@\S+\.\S+$/.test(v)) { state.error = 'Enter a valid email address, like name@gmail.com.'; draw(); return; } sendEmail(v); }
    if (e.target.matches('[data-em-code]')) { const c = e.target.querySelector('input').value.replace(/\D/g, ''); if (c.length !== 6) { state.error = 'Enter the 6 digits from the email.'; draw(); return; } sendCode(c); }
  }, true);
  document.addEventListener('input', e => {
    if (!box?.contains(e.target)) return;
    if (e.target.matches('#em-code')) { const c = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value !== c) e.target.value = c; if (c.length === 6 && !state.busy) sendCode(c); }
    if (e.target.matches('#em-email')) { state.email = e.target.value; const b = box.querySelector('.em-go'), v = state.user.email || {}; if (b) b.textContent = v.suggest && v.suggest_verified && state.email.trim().toLowerCase() === v.suggest ? 'Confirm' : 'Send code'; }
  }, true);
  document.addEventListener('click', async e => {
    if (!box?.contains(e.target)) return;
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-em-resend]')) { e.preventDefault(); sendEmail(state.email); }
    if (t.matches('[data-em-change]')) { e.preventDefault(); state.step = 'email'; state.error = ''; draw(); }
    if (t.matches('[data-em-cancel]')) { e.preventDefault(); close(); }
    if (t.matches('[data-em-signout]')) { e.preventDefault(); try { await api('/api/logout', 'POST', {}); } catch {} location.href = '/purchase'; }
  }, true);
  document.addEventListener('keydown', e => { if (box && e.key === 'Escape' && state && !state.required) close(); });

  window.EmailGate = {
    check(user, onDone) { if (user?.email?.required) { if (!box) show(user, onDone, true); } else if (box && state?.required) close(); },
    open(user, onDone) { if (user) show(user, onDone, false); },
    // One line for the review step of a trial or order.
    line(user, why = '') {
      if (user?.role !== 'customer') return '';
      const v = user.email || {};
      const label = v.pending ? 'Confirm email' : v.confirmed ? 'Change' : 'Add email';
      const message = v.pending ? 'Enter the code sent to <strong>' + esc(v.pending.email) + '</strong>.'
        : v.confirmed ? 'We’ll email you at <strong>' + esc(v.email) + '</strong>' + (why ? ' ' + esc(why) : '') + '.'
        : 'Add an email address for setup updates and reminders.';
      return '<p class="em-line">' + MAIL + '<span>' + message + '</span> <button type="button" class="em-link" data-action="email-change">' + label + '</button></p>';
    },
  };
})();
