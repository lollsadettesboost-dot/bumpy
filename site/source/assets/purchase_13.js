'use strict';
// Purchase / free-trial request form.
// Flow: 1) paste a server invite (Bumpy looks the server up)  2) pick listing bots  3) choose payment
//       → sign in → review → submit. Each picked bot on a server is one bumper.
const root = document.querySelector('#purchase');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const money = c => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(c / 100);
const discordIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.7 5.3a18 18 0 0 0-4.4-1.4l-.5 1a16 16 0 0 0-5.6 0l-.5-1a18 18 0 0 0-4.4 1.4C1.5 9.5.7 13.5 1.1 17.4a18 18 0 0 0 5.4 2.7l1.1-1.8-1.7-.8.4-.3a13 13 0 0 0 11.4 0l.4.3-1.7.8 1.1 1.8a18 18 0 0 0 5.4-2.7c.5-4.5-.8-8.5-3.2-12.1ZM8.5 14.9c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>';
const STORE = 'bumpy-purchase-v2';

// Listing bots shown as cards. DISBOARD Standard and Pro share one bot, so only one can be picked per server.
const BOTS = [
  {key: 'disboard', title: 'DISBOARD', note: 'Every 2 hours', preset: 'disboard', family: 'disboard'},
  {key: 'disboard_pro', title: 'DISBOARD Pro', note: 'Faster bumps · needs DISBOARD Pro', preset: 'disboard_pro', family: 'disboard'},
  {key: 'discadia', title: 'Discadia', note: 'Free, Lite or King', preset: 'discadia_free', tiers: [['discadia_free', 'Free · once a day'], ['discadia_lite', 'Lite · every 12 hours'], ['discadia_king', 'King · every 6 hours']]},
  {key: 'onebump', title: 'OneBump', note: 'Every 2 hours', preset: 'onebump_free'},
  {key: 'disgoat', title: 'DISGOAT', note: 'Every 2 hours', preset: 'disgoat_free'},
  {key: 'disrune', title: 'Disrune', note: 'Every 2 hours', preset: 'disrune'},
  {key: 'custom', title: 'Other bot', note: 'Any bot with a slash command', preset: 'custom'},
];
const METHODS = [
  ['patreon', 'PayPal or card', 'Monthly subscription through Patreon · renews by itself'],
  ['crypto', 'Cryptocurrency', 'BTC, SOL, LTC and more'],
  ['bank', 'Other payment methods', 'Bank transfer, Binance and more · arranged with our team'],
  ['trial', 'Free trial', '7 days · 1 bot on 1 server'],
];
// Crypto is paid on Heleket's page when the team has switched it on (cat.crypto_auto).
const autoCrypto = () => draft.method === 'crypto' && Boolean(cat?.crypto_auto);
const waitingPay = r => Boolean(r?.autopay && !r.paid_at && !['closed', 'completed'].includes(r.status));
let coinInfo = null, upgradeInfo = null, upgradeUnavailable = false;
async function loadCoins() { if (coinInfo || !cat?.crypto_auto || user?.role !== 'customer') return; try { coinInfo = await api('/api/crypto/coins'); } catch { coinInfo = {coins: []}; } render(); }
const pct = n => (Math.round(n * 10) / 10) + '%';
function feeNote() {
  if (!coinInfo) loadCoins();
  const lo = coinInfo?.fee_low, hi = coinInfo?.fee_high;
  const fee = lo ? ' (' + (lo === hi ? pct(lo) : pct(lo) + '–' + pct(hi) + ', depending on the coin') + ')' : '';
  return '<p class="hint fee-note">💡 You choose your coin on the Heleket checkout page. You pay the blockchain network fee and Heleket’s payment fee' + fee + '. Both are added to the price and shown there before you send. Send the exact amount it shows.</p>';
}
// Each payment method's icon (a line drawing in its own colour) and its badges.
const METHOD_ART = {
  patreon: ['#8ea6ff', '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>'],
  crypto: ['#f7a531', '<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5V12c0 1.66 3.13 3 7 3s7-1.34 7-3V6.5M5 12v5.5c0 1.66 3.13 3 7 3s7-1.34 7-3V12"/>'],
  bank: ['#5fd3a6', '<path d="M3 9.5 12 4l9 5.5M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18"/>'],
  trial: ['#e7a6ff', '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M12 9v11M3.5 13.5h17M12 9C10.6 5.6 6.8 5 6.8 7.4S9.6 9 12 9Zm0 0c1.4-3.4 5.2-4 5.2-1.6S14.4 9 12 9Z"/>'],
};
const coin = (kind, inner, label) => '<span class="coin ' + kind + '" title="' + label + '">' + inner + '</span>';
function methodBadges(id) {
  if (id === 'patreon') return '<span class="coins">' + coin('paypal', '<img src="/brands/paypal.svg" alt="">', 'PayPal') + coin('visa', '<img src="/brands/visa.svg" alt="">', 'Visa') + coin('mc', '<svg viewBox="0 0 24 16" aria-hidden="true"><circle cx="8.5" cy="8" r="6.5" fill="#eb001b"/><circle cx="15.5" cy="8" r="6.5" fill="#f79e1b" fill-opacity=".92"/></svg>', 'Mastercard') + coin('patreon', '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="14.6" cy="9.4" r="7.4"/><rect x="2.6" y="2" width="3.6" height="20" rx=".6"/></svg>', 'Paid through Patreon') + '<em>via Patreon</em></span>';
  if (id === 'crypto') return '<span class="coins">' + coin('usdt', '<b>₮</b>', 'USDT') + coin('btc', '<img src="/brands/bitcoin.svg" alt="">', 'Bitcoin') + coin('sol', '<img src="/brands/solana.svg" alt="">', 'Solana') + coin('ltc', '<img src="/brands/litecoin.svg" alt="">', 'Litecoin') + '<em>+ more</em></span>';
  if (id === 'bank') return '<span class="coins">' + coin('bnb', '<img src="/brands/binance.svg" alt="" class="dark">', 'Binance') + coin('bank', '<svg viewBox="0 0 24 24"><path d="M3 9.5 12 4l9 5.5M6 10v7M10 10v7M14 10v7M18 10v7M3 19.5h18"/></svg>', 'Bank transfer') + '<em>and more</em></span>';
  if (id === 'trial') return '<span class="pill-free">Free · no card needed</span>';
  return '';
}
const patreonLimit = () => maxTier() || cat.prices.length;
const patreonOver = () => count() > patreonLimit();
function methodCard(id, title, note) {
  const [, icon] = METHOD_ART[id] || ['', ''], on = draft.method === id, over = (id === 'patreon' && patreonOver()) || (id==='bank' && count()>cat.prices.length), out = (id === 'trial' && cat?.trial_available === false) || over;
  if(over)note=(id==='bank'?'Other methods support up to '+cat.prices.length:'PayPal or card supports up to '+patreonLimit())+' slots. Choose crypto for '+count()+'.';
  return '<button type="button" class="method rich' + (on ? ' selected' : '') + '" data-method="' + id + '" aria-pressed="' + on + '"' + (out ? ' disabled' : '') + '>'
    + '<span class="m-icon m-' + id + '" aria-hidden="true"><svg viewBox="0 0 24 24">' + icon + '</svg></span>'
    + '<span class="m-text"><strong>' + title + '</strong><small>' + (over ? esc(note) : out ? 'Out of stock right now · check back soon' : id === 'crypto' && cat?.crypto_auto ? 'Instant checkout · choose a supported coin' : note) + '</small>' + (out ? '' : methodBadges(id)) + '</span>'
    + (on ? '<span class="m-check" aria-hidden="true">✓</span>' : '') + '</button>';
}
const methodLabel = id => id === 'slot' ? 'Free slot' : id === 'promo' ? 'Promo code' : (METHODS.find(m => m[0] === id) || [, id])[1];
const freeSlots = () => user?.role === 'customer' ? (user.free_slots || 0) : 0;
// A trial is offered only to people who have not had one.
const methods = () => METHODS.filter(m => m[0] !== 'trial' || (cat?.trial_available && (!user?.slots || user.slots.trial_available)));
const resumeId=new URLSearchParams(location.search).get('resume')||'';
let checkoutReminder=false;
const wantMore = new URLSearchParams(location.search).get('more') === '1';
const pickedTier = Number(new URLSearchParams(location.search).get('tier')) || 0;
function mode() {
  if (wantMore && user?.role === 'customer') return 'more';
  if (user?.role === 'customer' && freeSlots() > 0 && new URLSearchParams(location.search).get('setup') === '1') return 'setup';
  if (user?.role !== 'customer' || draft.method === 'trial') return 'new';
  if (freeSlots() > 0 && !wantMore) return 'setup';
  return user.slots?.method ? 'more' : 'new';
}

let cat, user, csrf = '', stage = 'build', authMode = 'login', busy = false, error = '', saved = null, history = [];
const newServer = () => ({invite: '', name: '', guild_id: '', icon: '', members: null, lookup: 'idle', lookupError: '', channel_id: '', bots: [],
  account_source: 'managed', management: 'team', verification_required: false, channel_visibility: 'public'});
const fresh = () => ({id: crypto.randomUUID(), servers: [newServer()], method: 'patreon', discord_contact: '', notes: '', target: 0, spare: 0});
let draft = fresh(), landingQuote=false;
try { const kept = JSON.parse(sessionStorage.getItem(STORE) || 'null'); if (Array.isArray(kept?.servers)) draft = {...draft, ...kept}; } catch {}
{
  const params = new URLSearchParams(location.search), plan = Number(params.get('plan'));
  if (Number.isInteger(plan) && plan >= 1 && plan <= 100) {
    draft.target=plan;
    if(params.get('quote')==='1'&&!draft.promo&&!draft.spare&&draft.servers.every(s=>!s.invite&&!s.guild_id&&!s.bots.length)){
      draft.servers=[];draft.spare=plan;
      landingQuote=true;
    }
  }

  const code = (params.get('code') || '').trim().slice(0, 40); if (code && !draft.promo) { draft.promoInput = code; draft.promoOpen = true; }
}
const remember = () => { try { sessionStorage.setItem(STORE, JSON.stringify(draft)); } catch {} };
const fromServer = (() => { const q = new URLSearchParams(location.search), guild = q.get('guild'); return /^\d{15,22}$/.test(guild || '') ? {guild_id: guild, name: (q.get('name') || '').slice(0, 100), invite: (q.get('invite') || '').slice(0, 180), apps: (q.get('apps') || '').split(',').filter(Boolean)} : null; })();
if (fromServer) { draft = fresh(); draft.servers = [{...newServer(), guild_id: fromServer.guild_id, name: fromServer.name, invite: fromServer.invite, lookup: 'ok'}]; }
// From the homepage invite box (/purchase?invite=...): fill in that server and look it up once the page has loaded.
const fromInvite = fromServer ? '' : (new URLSearchParams(location.search).get('invite') || '').trim().slice(0, 180);
let inviteToLookup = -1;
if (fromInvite) {
  const same = draft.servers.findIndex(s => s.invite.trim() === fromInvite);
  if (same >= 0) inviteToLookup = draft.servers[same].lookup === 'ok' ? -1 : same;
  else { const empty = draft.servers.findIndex(s => !s.bots.length && !s.invite && !s.guild_id); if (empty >= 0) draft.servers[empty].invite = fromInvite; else draft.servers.push({...newServer(), invite: fromInvite}); inviteToLookup = empty >= 0 ? empty : draft.servers.length - 1; }
}
const takenHere = (s, b) => fromServer && s.guild_id === fromServer.guild_id && fromServer.apps.includes(b.key === 'custom' ? '' : (cat?.presets.find(p => p.id === b.preset)?.application_id || ''));

// ---- derived values ----
const total = () => draft.servers.reduce((n, s) => n + s.bots.length, 0);
// Slots for later: paid now, servers added from the dashboard. Paid plans only; trials and free codes need a server.
const laterAllowed = () => ['patreon', 'crypto', 'bank'].includes(draft.method) && mode() === 'new';
const priceTable = () => draft.method === 'crypto' ? (cat?.crypto_prices || cat?.prices) : cat?.prices;
const maxOrder = () => priceTable()?.length || 24;
const spare = () => laterAllowed() ? Math.max(0, Math.min(100, Number(draft.spare) || 0)) : 0;
const count = () => total() + spare();
const blank = s => !s.bots.length && !s.invite && !s.guild_id;
const presetName = id => id === 'custom' ? 'Other bot' : (cat.presets.find(p => p.id === id)?.name || id);
const botFor = preset => BOTS.find(b => b.preset === preset || b.tiers?.some(t => t[0] === preset)) || BOTS.at(-1);
function setups() {
  return draft.servers.flatMap(s => s.bots.map(b => ({
    name: s.name, invite: s.invite, guild_id: s.guild_id, channel_id: s.channel_id, bumper: b.preset,
    account_source: s.account_source, management: s.management, verification_required: s.verification_required, channel_visibility: s.channel_visibility,
    application_id: b.application_id || '', command_name: b.command_name || 'bump', interval_minutes: Number(b.interval_minutes) || 120,
  })));
}

// ---- small helpers ----
function toast(message) { const t = document.querySelector('#toast'); t.textContent = message; clearTimeout(toast.timer); toast.timer = setTimeout(() => t.textContent = '', 6500); }
async function api(url, method = 'GET', body) {
  const r = await fetch(url, method === 'GET' && body === undefined ? {headers: {'X-CSRF-Token': csrf}} : {method, headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf}, body: body === undefined ? undefined : JSON.stringify(body)});
  let v;
  try { v = await r.json(); } catch { throw new Error(r.ok ? 'Could not read the response. Refresh the page and try again.' : 'This payment option isn’t working right now. Please try again later, or pick another payment method.'); }
  if (!r.ok) throw new Error(v.error || 'Please try again.');
  return v;
}
const field = (attrs, label, value, extra = '') => '<label>' + label + '<input ' + attrs + ' value="' + esc(value) + '" ' + extra + '></label>';
const select = (attrs, label, choices, current) => '<label>' + label + '<select ' + attrs + '>' + choices.map(([v, l]) => '<option value="' + v + '"' + (String(v) === String(current) ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>';

// ---- server lookup from invite ----
async function lookup(i) {
  const s = draft.servers[i], code = s.invite.trim();
  if (!code) { s.lookup = 'idle'; render(); return; }
  s.lookup = 'loading'; render();
  try {
    const v = await api('/api/setup/invite?invite=' + encodeURIComponent(code));
    if (draft.servers[i] !== s || s.invite.trim() !== code) return;
    Object.assign(s, {name: v.name, guild_id: v.guild_id, invite: v.invite, icon: v.icon, members: v.members, lookup: 'ok', lookupError: '', justFound: true});
  } catch (e) {
    if (s.invite.trim() !== code) return;
    Object.assign(s, {lookup: 'error', lookupError: e.message, guild_id: '', icon: '', members: null});
  }
  remember(); render();
}

// ---- views ----
function serverCard(s, i) {
  const trial = draft.method === 'trial';
  const found = s.lookup === 'ok'
    ? '<div class="found' + (s.justFound ? ' just-found' : '') + '">' + (s.icon ? '<img src="' + esc(s.icon) + '" alt="">' : '<span class="found-icon">' + esc((s.name || '?').slice(0, 2)) + '</span>') + '<div><strong>' + esc(s.name) + '</strong><small>' + (s.members ? s.members.toLocaleString() + ' members · ' : '') + 'Server found ✓</small></div></div>'
    : s.lookup === 'loading' ? '<p class="hint">Looking up your server…</p>'
    : s.lookup === 'error' ? '<p class="error">' + esc(s.lookupError) + '</p><p class="hint">Check that the invite has not expired, or enter the server details yourself:</p><div class="two">' + field('data-s="' + i + '" data-f="name" maxlength="100"', 'Server name', s.name) + field('data-s="' + i + '" data-f="guild_id" maxlength="22" inputmode="numeric"', 'Server ID', s.guild_id) + '</div>'
    : '';
  const bots = BOTS.map(b => {
    const picked = s.bots.find(x => botFor(x.preset).key === b.key);
    if (takenHere(s, b)) return '<button type="button" class="bot taken" disabled><strong>' + b.title + '</strong><small>Already set up ✓</small></button>';
    return '<button type="button" class="bot' + (picked ? ' selected' : '') + (justPicked === i + ':' + b.key ? ' just-picked' : '') + '" data-s="' + i + '" data-bot="' + b.key + '" aria-pressed="' + Boolean(picked) + '"><strong>' + b.title + '</strong><small>' + b.note + '</small></button>';
  }).join('');
  const extras = s.bots.map((b, j) => {
    const meta = botFor(b.preset);
    if (meta.tiers) return '<div class="bot-extra"><strong>' + meta.title + '</strong>' + select('data-s="' + i + '" data-b="' + j + '" data-f="preset"', 'Which Discadia plan does this server have?', meta.tiers, b.preset) + '</div>';
    if (meta.key === 'custom') return '<div class="bot-extra"><strong>Other bot</strong><p class="hint">Tell us which bot to use. Ask us in Discord if you are not sure.</p><div class="two">'
      + field('data-s="' + i + '" data-b="' + j + '" data-f="application_id" maxlength="22" inputmode="numeric"', 'Bot application ID', b.application_id)
      + field('data-s="' + i + '" data-b="' + j + '" data-f="command_name" maxlength="32"', 'Command (without /)', b.command_name) + '</div>'
      + field('data-s="' + i + '" data-b="' + j + '" data-f="interval_minutes" type="number" min="15" max="10080"', 'Minutes between bumps', b.interval_minutes) + '</div>';
    return '';
  }).join('');
  // One note: every picked bot must already be in the server (Bumpy checks it right after setup).
  const picked = s.bots.map(b => botFor(b.preset)), names = [...new Set(picked.map(m => m.key === 'custom' ? 'your other bot' : m.family === 'disboard' ? 'DISBOARD' : m.title))];
  const needs = !picked.length ? '' : '<div class="bot-needs"><strong>Before you start</strong><p>Make sure ' + (names.length === 1 ? names[0] + ' is' : names.slice(0, -1).join(', ') + ' and ' + names.at(-1) + ' are') + ' already in your server. Bumpy checks this right after setup and tells you if something is missing.</p>'
    + (picked.some(m => m.family === 'disboard') ? '<p>For DISBOARD, your server must also be listed on DISBOARD' + (picked.some(m => m.key === 'disboard_pro') ? ' with an active DISBOARD Pro subscription' : '') + '. <a href="https://disboard.org/dashboard/servers" target="_blank" rel="noopener noreferrer">Add it on DISBOARD ↗</a></p>' : '') + '</div>';
  const advanced = '<details class="advanced"><summary>Advanced options</summary><div class="fields">'
    + select('data-s="' + i + '" data-f="account_source"', 'Accounts', [['managed', 'Use Bumpy accounts (recommended)'], ['own', 'Use my own accounts']], s.account_source)
    + select('data-s="' + i + '" data-f="management"', 'Who adjusts settings', [['team', 'The Bumpy team'], ['customer', 'Me, in my dashboard']], s.management)
    + select('data-s="' + i + '" data-f="channel_visibility"', 'Is the bump channel private?', [['public', 'No, everyone can see it'], ['private', 'Yes, it is private']], s.channel_visibility)
    + select('data-s="' + i + '" data-f="verification_required"', 'Do new members need to verify?', [['false', 'No'], ['true', 'Yes, there is a verification step']], String(s.verification_required))
    + (s.account_source === 'own' ? '<p class="hint">You will add your accounts securely in your dashboard. Never paste tokens into this form or Discord.</p>' : '')
    + '</div></details>';
  return '<section class="server-card"><div class="server-head"><h3>' + (draft.servers.length > 1 ? 'Server ' + (i + 1) : 'Your server') + '</h3>'
    + (draft.servers.length > 1 ? '<button type="button" class="link" data-remove="' + i + '">Remove</button>' : '') + '</div>'
    + '<label>Server invite link<div class="row"><input data-s="' + i + '" data-f="invite" value="' + esc(s.invite) + '" maxlength="180" placeholder="discord.gg/your-server" autocomplete="off"><button type="button" data-find="' + i + '">Find</button></div></label>'
    + found
    + field('data-s="' + i + '" data-f="channel_id" maxlength="120" placeholder="Channel ID or link · optional" autocomplete="off"', 'Bump channel', s.channel_id)
    + '<p class="hint">Right-click the channel in Discord → Copy Link (or Copy Channel ID). Bumping starts by itself once our accounts can use it. Not sure? Leave it empty and pick it later.</p>'
    + '<h4>Which bots should we bump here?' + (trial ? ' <span class="hint">· pick one for your trial</span>' : '') + '</h4><div class="bot-grid">' + bots + '</div>' + extras + needs + advanced + '</section>';
}
// Accepts a channel ID or a link like discord.com/channels/<server>/<channel>.
function channelId(v) { const m = String(v).trim().match(/channels\/\d+\/(\d{15,22})/); return m ? m[1] : String(v).trim(); }
function setupView() {
  const n = total();
  return discordCard() + '<p class="hint">Each bot you pick on a server uses one of your free slots.</p>'
    + draft.servers.map(serverCard).join('')
    + '<button type="button" class="add" data-action="add-server" ' + (draft.servers.length >= freeSlots() ? 'disabled' : '') + '>+ Add another server</button>'
    + (draft.servers.length >= freeSlots() ? '<p class="hint">That is all your free slots. <a href="/purchase?more=1">Get more slots</a> to add more servers.</p>' : '')
    + '<p class="notice">Bumpy sets it up for you: our accounts join your server, then bumping starts by itself. You can follow each step on your dashboard.</p>'
    + '<p class="hint">By adding a server you agree to our <a href="/terms" target="_blank">Terms</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</p>'
    + (restockingNow() ? '<p class="restock-banner"><span class="restock-dot" aria-hidden="true"></span><span><strong>We’re restocking bump accounts.</strong> New servers can’t be added for a little while. Your slots stay on your plan. Billing continues during restocking. Contact support for an extension.</span></p>' : '')
    + '<div class="actions split"><a href="/purchase?more=1">Need more slots?</a><button class="primary" data-action="add-now"' + (restockingNow() ? ' disabled' : '') + '>Add my server' + (n > 1 ? 's' : '') + ' →</button></div>';
}
// Pool accounts are restocking: new pool setups in free slots wait (own-account setups are not affected).
const restockingNow = () => Boolean((user?.slots?.restocking || cat?.restocking) && draft.servers.some(s => s.account_source !== 'own'));
function setupSummary() {
  const n = total(), s = user.slots || {};
  return '<aside class="summary"><span class="eyebrow">Your slots</span><div class="total">' + freeSlots() + '<small> free</small></div><div class="per">' + (s.total ? (s.used || 0) + ' of ' + s.total + ' in use' : '') + '</div>'
    + '<p>' + (n ? 'This uses ' + n + ' of your ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') + '. Nothing more to pay.' : 'Pick a bot to fill a slot. Nothing more to pay.') + '</p>'
    + (s.method === 'trial' && s.due_date ? '<p class="hint">Free trial until ' + esc(s.due_date) + '.</p>' : '') + '</aside>';
}
// "Get more slots": three highlighted plans and method-specific custom sizes. Each size offers PayPal or card
// (when it has a Patreon tier) and crypto (when crypto checkout is on).
const FEATURE_TAG = {1: 'Starter', 3: 'Most popular', 6: 'Growth'};
let customSlots = new URLSearchParams(location.search).has('quote')?draft.target:0, lastOffers = [], offerAuto = true;
const maxTier = () => Math.max(0, ...(cat?.plans || []).map(p => p.slots));
function firstCryptoPurchase() {
  return Boolean(cat?.crypto_auto && user?.slots && !user.slots.method && !user.slots.total);
}
function planOffers(have, automatic) {
  const out = [];
  for (let n = have + 1; n <= (cat.crypto_prices || cat.prices).length; n++) {
    const tier = automatic ? (cat.plans || []).find(p => p.slots === n) : null, crypto = upgradeInfo?.options?.find(o => o.slots === n) || null;
    if (tier || crypto || (firstCryptoPurchase() && (cat.crypto_prices || cat.prices)[n-1]>0)) out.push({n, tier, crypto, cents: tier?.cents || crypto?.monthly_cents || (cat.crypto_prices || cat.prices)[n - 1]});
  }
  return out;
}
function stockNotice(n) {
  if(!(n>cat.standard_capacity))return '';
  return '<p class="restock-banner" role="status">We’re restocking. '+(cat.standard_capacity?'Shared stock currently covers about '+Number(cat.standard_capacity)+' additional standard setups.':'No more standard setups can start right now.')+' You keep all purchased slots. Billing starts at payment, including slots for later. Contact support for a billing extension if delayed.</p>';
}
function pendingUpgrade(){
  return ['waiting','partial','confirming','review','underpaid','locked'].includes(upgradeInfo?.last?.status);
}
function stockNeeded(n){
  const slots=user?.slots;
  const held=upgradeInfo?.reactivate?upgradeInfo.saved:slots?.method==='trial'?(slots.trial?.server&&!slots.trial?.removed?1:0):slots?.total;
  return Math.max(0,n-(held||0));
}
function offerButtons(o) {
  if(pendingUpgrade())
    return '<small>Finish your existing payment or contact support before starting another.</small>';
  const delay=stockNeeded(o.n)>cat.standard_capacity;
  return (delay?'<small class="stock-flag">Restock needed for '+(stockNeeded(o.n)-cat.standard_capacity)+' slot'+(stockNeeded(o.n)-cat.standard_capacity===1?'':'s')+'</small>':'') + (o.tier ? patreonPay(o.tier, '/purchase?more=1&tier=' + o.n, 'Pay with PayPal or card') : '')
    + (firstCryptoPurchase() ? '<button data-action="first-crypto" data-slots="' + o.n + '">Pay with crypto</button>' : '')
    + (o.crypto ? '<button class="' + (o.tier ? '' : 'primary') + '" data-action="crypto-upgrade" data-slots="' + o.n + '">' + (o.crypto.now_cents !== o.crypto.monthly_cents ? 'Pay ' + money(o.crypto.now_cents) + ' with crypto' : 'Pay with crypto') + '</button>' : '');
}
function offerFacts(o) {
  const save = o.n > 1 ? Math.round(100 * (1 - o.cents / (o.n * cat.prices[0]))) : 0;
  const other=o.crypto?.monthly_cents || (firstCryptoPurchase()?cat.crypto_prices?.[o.n-1]:null);
  const different=other && o.tier && other!==o.cents;
  return (different?'<small>Crypto '+money(other)+' / month</small>':'')+'<small>' + money(Math.round(o.cents / o.n)) + ' per slot' + (save > 0 ? ' · save ' + save + '%' : '') + '</small>'
    + (o.crypto && o.crypto.now_cents !== o.crypto.monthly_cents ? '<small>With crypto: ' + money(o.crypto.now_cents) + ' now for the ' + upgradeInfo.days_left + ' day' + (upgradeInfo.days_left === 1 ? '' : 's') + ' until your due date</small>' : '')
    + (o.tier || !offerAuto ? '' : '<small>Crypto checkout</small>');
}
function planCard(o, tag) {
  return '<article class="plan' + (tag === 'Most popular' ? ' featured' : '') + '">' + (tag ? '<span class="plan-tag">' + tag + '</span>' : '')
    + '<strong>' + o.n + ' slot' + (o.n === 1 ? '' : 's') + '</strong><div class="price">' + money(o.cents) + '<small> / month</small></div>' + offerFacts(o) + '<div class="offer-actions">' + offerButtons(o) + '</div></article>';
}
// Keep the range element mounted so dragging and keyboard focus survive each update.
function syncOffer(range){
  const i=Number(range.value), o=lastOffers[i], card=range.closest('.custom-plan');
  if(!card||!o)return;
  customSlots=o.n;
  const slots=o.n+' slot'+(o.n===1?'':'s');
  range.setAttribute('aria-valuetext',slots);
  card.querySelector('output').textContent=slots;
  card.querySelector('[data-action="custom-down"]').disabled=i===0;
  card.querySelector('[data-action="custom-up"]').disabled=i===lastOffers.length-1;
  card.querySelector('.cw-price').innerHTML='<div class="price">'+money(o.cents)+'<small> / month</small></div>'+offerFacts(o);
  card.querySelector('.cw-pay').innerHTML=offerButtons(o);
}
function customCard(offers) {
  const sizes = offers.map(o => o.n);
  if (!sizes.includes(customSlots)) customSlots = sizes.find(n => !FEATURE_TAG[n]) || sizes[0];
  const o = offers.find(x => x.n === customSlots), i = sizes.indexOf(customSlots);
  return '<article class="plan custom-plan custom-wide"><span class="plan-tag">Custom size</span><div class="cw-pick"><strong>Choose your slot count &middot; ' + sizes[0] + ' to ' + sizes[sizes.length - 1] + '</strong>'
    + '<input type="range" class="custom-range" min="0" max="' + (sizes.length - 1) + '" step="1" value="' + i + '" aria-valuetext="'+o.n+' slots" aria-label="Number of slots"  data-custom-range>'
    + '<div class="custom-row"><button type="button" class="step" data-action="custom-down" aria-label="Fewer slots"' + (i <= 0 ? ' disabled' : '') + '>−</button><output aria-live="polite">' + o.n + ' slot' + (o.n === 1 ? '' : 's') + '</output><button type="button" class="step" data-action="custom-up" aria-label="More slots"' + (i >= sizes.length - 1 ? ' disabled' : '') + '>+</button></div></div>'
    + '<div class="cw-price" aria-live="polite"><div class="price">' + money(o.cents) + '<small> / month</small></div>' + offerFacts(o) + '</div><div class="cw-pay">' + offerButtons(o) + '</div></article>';
}
function moreView() {
  const s = user.slots || {}, have = upgradeInfo?.reactivate ? Math.max(0,upgradeInfo.saved-1) : s.method === 'trial' ? 0 : (s.total || 0);
  // PayPal or card (Patreon) for new, trial and Patreon customers; crypto for anyone when it is on.
  const automatic = !s.method || s.method === 'trial' || s.method === 'patreon';
  const up = upgradeInfo, last = up?.last;
  const due = up?.due_date ? new Date(up.due_date + 'T00:00:00Z').toLocaleDateString(undefined, {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '';
  const shown = !automatic && up && !up.trial && Number.isInteger(up.have) ? up.have : have;
  const trial = s.trial;
  const savedSetup = trial?.removed ? '' : trial?.server;
  const retained = savedSetup && trial.keep_until > Date.now();
  const expired = trial?.ends_at && Date.now() >= trial.ends_at;
  const trialText = savedSetup && (!expired || retained)
    ? (expired ? 'Your trial has ended. ' : '') + 'Your setup for <strong>' + esc(savedSetup) + '</strong> uses one slot.' + (expired && retained ? ' Saved until ' + esc(new Date(trial.keep_until).toLocaleDateString(undefined,{timeZone:'Asia/Karachi',day:'numeric',month:'long',year:'numeric'})) + '.' : '') + ' For example, a 3-slot plan covers this setup plus two additional servers.'
    : 'Choose the total slots you want. After payment, add your servers from the dashboard.';
  const resume = up?.reactivate;
  const retainedText=up?.saved ? 'You have '+up.saved+' saved setup'+(up.saved===1?'':'s')+'. Choose enough slots to cover them.' : 'No server setups are saved. Add your servers after payment.';
  const intro = resume ? '<div class="intro"><span class="eyebrow">Subscription expired</span><h1>Reactivate your <span>subscription.</span></h1><p>'+retainedText+' Your new billing month starts when payment is confirmed.</p></div>' :
    '<div class="intro"><span class="eyebrow">Your plan</span><h1>' + (s.method==='trial'||!s.method?'Choose your <span>plan.</span>':'Get more <span>slots.</span>') + '</h1><p>' + (s.method==='patreon'&&!shown?'No active slots are available. Check billing for your membership status.':!s.method ? 'Choose how many slots to buy. You can add your servers after payment.' : s.method === 'trial' ? trialText : 'Your current plan has ' + shown + ' slot' + (shown === 1 ? '' : 's') + '. Choose a larger plan' + (due && !automatic ? ' and your due date stays ' + esc(due) : '') + '.') + ' One slot is one bot bumping one server.</p></div>';
  const back = '<div class="actions split">' + (freeSlots() ? '<a href="/purchase?setup=1">Set up a server in your ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') + ' →</a>' : '<span></span>') + '<a class="button" href="/dashboard">Back to dashboard</a> <a class="button" href="/billing">View billing</a></div>';
  if(upgradeUnavailable && s.method)return intro+'<section class="form-card"><h2>We couldn’t check your payment status</h2><p>Check again before starting a new payment.</p><button class="primary" data-action="retry-upgrade">Try again</button>'+back+'</section>';
  if(pendingUpgrade()){
    lastOffers=[];
    const detail=last.status==='confirming'?'Payment received. Wait for confirmation before sending anything else.':
      last.status==='partial'?'Part of your payment arrived. Check the remaining balance on the original invoice.':
      last.status==='waiting'?'Continue with your existing invoice.':'Please contact support with your transaction reference before paying again.';
    const link=['partial','waiting'].includes(last.status)&&last.url?'<a class="button primary" href="'+esc(last.url)+'">Continue payment &rarr;</a>':'';
    return intro+'<section class="form-card"><h2>Existing payment</h2><p role="status">'+detail+'</p><div class="actions">'+link+(last.can_cancel?'<button type="button" data-action="cancel-upgrade" data-id="'+esc(last.id)+'">Cancel checkout</button>':'')+'<button data-action="retry-upgrade">Check status</button><a class="button" target="_blank" rel="noopener noreferrer" href="'+esc(cat.support)+'">Discord support</a></div>'+back+'</section>';
  }
  if (!automatic && up?.renew_first) return intro + '<section class="form-card"><p>Your plan needs renewing first. Renew on the Billing page, then come back to add slots.</p><div class="actions"><a class="button primary" href="/billing">Open Billing →</a></div></section>';
  const offers = planOffers(have, automatic); lastOffers = offers; offerAuto = automatic;
  if (!offers.length) return intro + '<section class="form-card">' + (automatic ? '<p>You are on our largest plan. For more slots, ask our team on Discord.</p>' : '<p>Your plan is paid by ' + esc({crypto: 'cryptocurrency', bank: 'bank transfer', paypal: 'PayPal', other: 'an arrangement with our team'}[s.method] || 'our team') + '. To add slots, message our team on Discord and they update your plan.</p><div class="actions"><a class="button primary" href="' + esc(cat.support) + '" target="_blank" rel="noopener noreferrer">Ask our team on Discord ↗</a></div>') + back + '</section>';
  const featured = (cat.featured || [1, 3, 6]).map(n => offers.find(o => o.n === n)).filter(Boolean);
  const anyTier = offers.some(o => o.tier);
  return intro + '<section class="form-card">'
    + (resume?'<p class="notice">'+(automatic?'PayPal or card through Patreon covers up to '+maxTier()+' slots. ':'')+'Crypto covers up to 100 slots. For a bank transfer or a custom plan, <a href="'+esc(cat.support)+'" target="_blank" rel="noopener noreferrer">contact support on Discord</a>.</p>':'')
    + (anyTier && cat.patreon_connect ? patreonNext((cat.plans || []).filter(p => p.slots > have)) : '')
    + (offers.some(o=>stockNeeded(o.n)>cat.standard_capacity)?'<p class="restock-banner">Capacity for new setups is limited. Plans marked for restock start billing at payment. Your slots stay yours while you wait. Ask support for an extension if delayed.</p>':'')
    + (featured.length ? '<div class="plan-grid plans-3">' + featured.map(o => planCard(o, FEATURE_TAG[o.n])).join('') + '</div>' : '') + customCard(offers)
    + (up?.options?.length ? feeNote() : '')
    + (anyTier && !cat.patreon_connect ? '<p class="notice"><strong>One thing to check:</strong> on Patreon, connect the same Discord account you use for Bumpy (Patreon → Settings → Connected apps → Discord). Bumpy then adds your slots by itself, usually within a few minutes.</p>' : '')
    + (s.method === 'patreon' && !resume ? '<p class="hint">Already a member? The button changes your tier; Patreon handles the difference.</p>' : '')
    + (resume?'':'<p class="hint">' + ((up?.options?.length || firstCryptoPurchase()) ? 'Paying by bank transfer?' : 'Paying with crypto or a bank transfer?') + ' <a href="' + esc(cat.support) + '" target="_blank" rel="noopener noreferrer">Ask our team on Discord</a>; they add the slots after payment.</p>')
    + back + '</section>';
}
let reminderJoined=false;
function trialReminder(){
  if(cat.trial_available || promoFree() || user?.slots?.trial_claimed || user?.slots?.previously_paid || user?.slots?.method) return '';
  const heading='<h3>7-day free trial</h3>';
  if(reminderJoined || user?.slots?.trial_waiting) return '<section id="trial-reminder" class="trial-box">'+heading+'<p role="status" class="notice">You’re on the list. We’ll email you once when a trial spot opens.</p></section>';
  const address=user?.email?.confirmed ? user.email.email : '';
  return '<form id="trial-reminder" class="fields trial-box">'+heading+'<p>All trial spots are currently taken.</p><label>Get one email when a spot opens<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required maxlength="254" value="'+esc(address)+'"></label><button class="secondary" type="submit">Notify me</button><p role="status" class="hint"></p></form>';
}
function buildView() {
  const trial = draft.method === 'trial';
  return '<div class="step"><b>1</b><h2>Your server and bots</h2></div>'
    + (draft.servers.length ? '<p class="hint">Each bot you pick on a server uses one slot.' + (laterAllowed() && !spare() && draft.servers.every(blank) ? ' Not ready yet? <button type="button" class="link" data-action="slots-only">Just buy slots, add servers later</button>' : '') + '</p>' : '')
    + (draft.servers.length ? draft.servers.map(serverCard).join('') : '<div class="later-empty"><span class="later-mark" aria-hidden="true">＋</span><div><strong>No server yet</strong><p>Pay for your slots now. Add servers from your dashboard whenever you’re ready, as accounts become available.</p></div><button type="button" class="secondary" data-action="add-server">Add a server now</button></div>')
    + (trial || !draft.servers.length ? '' : '<button type="button" class="add" data-action="add-server" ' + (total() >= maxOrder() || (draft.method === 'slot' && draft.servers.length >= freeSlots()) ? 'disabled' : '') + '>+ Add another server</button>' + (draft.method === 'slot' && draft.servers.length >= freeSlots() ? '<p class="hint">All your free slots are used here. <a href="/purchase?more=1">Get more slots</a> to add more servers.</p>' : ''))
    + (laterAllowed() ? laterRow() : '')
    + '<div class="step"><b>2</b><h2>' + (trial ? 'Your trial or a paid plan' : 'How would you like to pay?') + '</h2></div>' + (promoFree() ? '<div class="method-grid single"><button type="button" class="method selected promo-method" aria-pressed="true"><strong>Free with your code</strong><small>' + esc(draft.promo.label) + ' · no payment needed</small></button>' : '<div class="method-grid">'
    + methods().map(([id, title, note]) => methodCard(id, title, note)).join(''))
    + '</div>' + trialReminder() + promoBox() + '<p class="hint">' + (draft.method === 'slot' ? 'Uses a slot you already pay for. Nothing more to pay.' : draft.method === 'trial' ? 'Free for 7 days. No card needed and nothing is charged.' : promoFree() ? 'Bumpy sets everything up as soon as you send this. After the free time, you can renew with any payment method.' : autoCrypto() ? 'Nothing is charged yet. You pay with crypto on a secure checkout page at the last step.' : draft.method === 'patreon' && cat?.patreon_connect ? 'Nothing is charged yet. You pay on Patreon (PayPal or card) at the last step.' : 'Nothing is charged on this page. We confirm payment with you on Discord.') + '</p>'
    + (cat?.restocking && !['slot', 'trial'].includes(draft.method) ? '<p class="restock-banner"><span class="restock-dot" aria-hidden="true"></span><span>We’re restocking bump accounts right now. You can still buy; your setup waits in line and starts by itself as soon as accounts are ready.</span></p>' : '')
    + '<div class="actions"><button class="primary" data-action="continue">Continue →</button></div>';
}
function laterRow() {
  const n = spare(), full = count() >= maxOrder();
  return '<div class="later-row' + (n ? ' on' : '') + '"><div><strong>Slots for later</strong><small>' + (n ? n + ' slot' + (n === 1 ? '' : 's') + ' with no server yet. Add servers from your dashboard any time. Your plan starts when you pay.' : 'Buying for more servers than you have ready? Add slots for later.') + '</small></div>'
    + (draft.method==='crypto'?'<label class="bulk-count">Slots for later (up to '+Math.max(0,maxOrder()-total())+')<input id="bulk-count" type="number" inputmode="numeric" min="0" max="'+Math.max(0,maxOrder()-total())+'" step="1" value="'+n+'"></label>':'<div class="stepper"><button type="button" data-action="spare-down" aria-label="One less slot for later"' + (n ? '' : ' disabled') + '>−</button><output aria-live="polite">' + n + '</output><button type="button" data-action="spare-up" aria-label="One more slot for later"' + (full ? ' disabled' : '') + '>+</button></div>')+'</div>';
}
root.addEventListener('input',e=>{
 if(e.target.id!=='bulk-count'||draft.method!=='crypto')return;
 const n=e.target.valueAsNumber;
 if(!Number.isInteger(n)||n<0||n+total()>maxOrder()){
   e.target.setCustomValidity('Enter a whole number within the displayed limit.');
   e.target.setAttribute('aria-invalid','true');
   const summary=root.querySelector('.summary');
   if(summary)summary.innerHTML='<p role="alert">Enter a whole number from 0 to '+(maxOrder()-total())+' to see your total.</p>';
   root.querySelectorAll('.method-grid button').forEach(b=>b.disabled=true);
   return;
 }
 e.target.setCustomValidity('');e.target.removeAttribute('aria-invalid');
 draft.spare=n;remember();
 // Keep focus and caret in the numeric input while updating every payment option.
 const grid=root.querySelector('.method-grid');
 if(grid&&!promoFree())grid.innerHTML=methods().map(m=>methodCard(...m)).join('');
 const summary=root.querySelector('.summary');
 if(summary)summary.outerHTML=summaryView();
 if(count() && mode()==='new' && user?.role!=='admin')window.trackCheckout?.('checkout_configured');
 const description=e.target.closest('.later-row')?.querySelector('small');
 if(description)description.textContent=total()+' selected now + '+n+' for later = '+count()+' total slots. Billing starts when you pay.';
});
function accountView() {
  const trial = draft.method === 'trial' || draft.method === 'promo';
  return '<div class="step"><h2>Sign in to send your request</h2></div>'
    + '<p>' + (draft.method === 'promo' ? 'Free codes need Discord sign-in, so each code is used once per person.' : trial ? 'Free trials need Discord sign-in, so each server and account gets one trial.' : 'Sign in with Discord to link your account.') + '</p>'
    + (cat.discord.configured ? '<a class="button discord" href="/api/auth/discord/start?return_to=%2Fpurchase">' + discordIcon + ' Continue with Discord</a>' : '<button class="discord" disabled>' + discordIcon + ' Discord sign-in unavailable</button>')
    + (trial ? '' : '<div class="divider">or use a Bumpy account</div><div class="tabs"><button class="' + (authMode === 'login' ? 'selected' : '') + '" data-auth="login">Sign in</button><button class="' + (authMode === 'register' ? 'selected' : '') + '" data-auth="register">Create account</button></div>'
      + '<form id="account-form" class="fields">' + (authMode === 'register' ? '<label>Display name<input name="display_name" autocomplete="nickname" maxlength="100" required></label>' : '')
      + '<label>Username<input name="username" autocomplete="username" minlength="3" maxlength="64" required></label><label>Password<input name="password" type="password" autocomplete="' + (authMode === 'login' ? 'current-password' : 'new-password') + '" ' + (authMode === 'register' ? 'minlength="12"' : '') + ' maxlength="256" required></label>'
      + (authMode === 'register' ? '<span class="hint">At least 12 characters.</span>' : '') + '<button type="submit" class="primary">' + (authMode === 'login' ? 'Sign in & continue' : 'Create account & continue') + '</button></form>')
    + '<div class="actions"><button data-action="back">← Back</button></div>';
}
function serverSummary(rows, later = 0) {
  const byServer = new Map();
  for (const a of rows) { const k = a.guild_id || a.invite || a.name; if (!byServer.has(k)) byServer.set(k, {name: a.name || a.invite || a.guild_id, bots: []}); byServer.get(k).bots.push(presetName(a.bumper)); }
  return '<ul class="summary-list">' + [...byServer.values()].map(s => '<li><strong>' + esc(s.name) + '</strong><span>' + s.bots.map(esc).join(' · ') + '</span></li>').join('') + (later ? '<li class="later-item"><strong>' + later + ' slot' + (later === 1 ? '' : 's') + ' for later</strong><span>Add servers from your dashboard</span></li>' : '') + '</ul>';
}
function reviewView() {
  return '<div class="step"><h2>Check and send</h2></div><p>Signed in as <strong>' + esc(user.display_name) + '</strong>.</p>'
    + (window.EmailGate ? EmailGate.line(user, draft.method === 'trial' ? 'before your trial ends, and with setup updates' : 'with receipts, renewal reminders and setup updates') : '')
    + serverSummary(setups(), spare())
    + (!user.discord_id ? field('name="discord_contact" maxlength="100" placeholder="So our team can find you"', 'Your Discord username', draft.discord_contact) : '')
    + '<label>Anything else we should know? <span class="hint">· optional</span><textarea name="notes" maxlength="1000" placeholder="Never paste account tokens or passwords here.">' + esc(draft.notes) + '</textarea></label>'
    + (draft.promo && promoApplies() ? '<p class="promo-review">🎟️ <strong>' + esc(draft.promo.code) + '</strong> · ' + esc(draft.promo.label) + (promoFree() ? '' : ' · you pay ' + money(promoTotal()) + ' for the first month') + '</p>' : '')
    + (user?.email?.confirmed && user.email.sending && !user?.slots?.method && (draft.method==='patreon'||autoCrypto()) ? '<label class="hint"><input type="checkbox" name="checkoutReminder" '+(checkoutReminder?'checked':'')+'> Email me once tomorrow if I haven’t finished checkout.</label>' : '')
    + (autoCrypto() ? feeNote() : '')
    + '<p class="notice">' + (draft.method === 'promo' ? 'Bumpy starts setting this up right away: our accounts join your server, then bumping starts by itself. No payment needed until your free time ends.' : draft.method === 'slot' ? 'Bumpy starts setting this up right away: our accounts join your server, then bumping starts by itself. You can follow each step on the next screen or in your dashboard.' : draft.method === 'trial' ? 'Bumpy starts your trial right away: our accounts join your server, then bumping starts by itself. You can follow each step on the next screen or in your dashboard.' : draft.method === 'patreon' && cat?.patreon_connect ? 'Next you connect your Patreon account and join the plan on Patreon (PayPal or card). Bumpy sets everything up as soon as Patreon confirms the payment. No waiting for our team.' : autoCrypto() ? 'Next you pay on a secure Heleket checkout page with USDT, BTC, SOL, LTC or another coin. As soon as the payment confirms, Bumpy ' + (total() ? 'starts setting up your server by itself' : 'adds your slots') + '. No waiting for our team.' : 'Send your request, then contact Discord support with your reference to arrange payment.' + (spare() ? ' Once payment is confirmed, your ' + (total() ? 'slots for later show' : 'slots show') + ' on your dashboard, ready for servers.' : '')) + '</p>'
    + '<p class="hint">By sending this request you agree to our <a href="/terms" target="_blank">Terms</a>, <a href="/privacy" target="_blank">Privacy Policy</a> and <a href="/refunds" target="_blank">no-refund policy</a>.</p>'
    + '<div class="actions"><button data-action="back">← Edit</button><button class="primary" data-action="submit">' + (draft.method === 'promo' ? 'Start my free setup' : draft.method === 'slot' ? 'Add my server' : draft.method === 'trial' ? 'Request my free trial' : autoCrypto() || (draft.method === 'patreon' && cat?.patreon_connect) ? 'Continue to payment' : 'Send my request') + ' →</button></div>';
}
let lastQuote;
function checkoutSteps(){
 const current=stage==='review'?2:stage==='account'?1:0;
 const labels=['Choose slots','Account','Review'];
 const trial=stage==='build' && user?.role!=='admin' && !promoFree() && methods().some(m=>m[0]==='trial');
 return '<ol class="buy-path" aria-label="Checkout progress">'+labels.map((label,i)=>
 '<li'+(i===current?' aria-current="step"':i<current?' class="passed"':'')+'><b>'+(i<current?'✓':i+1)+'</b>'+label+'</li>').join('')+'</ol>'+
 (trial?'<button type="button" class="trial-pick" data-method="trial" aria-pressed="'+(draft.method==='trial')+'"><span><strong>'+(draft.method==='trial'?'Free trial selected':'Try one slot free')+'</strong><small>7 days · One server · No card required</small></span><b>'+(draft.method==='trial'?'✓':'Select →')+'</b></button>':'');
}
function summaryView(){
 const markup=quoteMarkup();
 const key=markup.match(/class="total">([^<]*)/)?.[1];
 const changed=lastQuote!==undefined && key!==lastQuote;
 lastQuote=key;
 return markup.replace('<aside class="summary','<aside aria-live="polite" class="summary'+(changed?' quote-change':''));
}
function quoteMarkup() {
  const n = draft.method === 'slot' ? total() : count(), trial = draft.method === 'trial', price = priceTable()[Math.max(1, n || 1) - 1];
  const split = (draft.method==='crypto'?stockNotice(n):'') + (spare() ? '<div class="per">' + (total() ? total() + ' set up now · ' : '') + spare() + ' for later</div>' : '');
  if (draft.method === 'slot') return '<aside class="summary"><span class="eyebrow">Your plan</span><div class="total">Included<small> · in your plan</small></div><div class="per">' + (n > freeSlots() ? 'You picked ' + n + ', but have ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') : n ? n + ' of your ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') : 'Pick a bot to start') + '</div><p>' + (n > freeSlots() ? 'Remove ' + (n - freeSlots()) + ' bot' + (n - freeSlots() === 1 ? '' : 's') + ', or choose a payment method below for the extra slots.' : 'Uses slots you already pay for. Setup starts as soon as you send this.') + '</p></aside>';
  if (draft.promo && !trial && n && promoApplies()) return '<aside class="summary"><span class="eyebrow">Your plan</span>'
    + '<div class="total">' + (promoFree() ? 'Free' : money(promoTotal())) + '<small>' + (promoFree() ? ' · ' + esc(draft.promo.days ? draft.promo.days + ' day' + (draft.promo.days === 1 ? '' : 's') : 'first month') : ' first month') + '</small></div>'
    + '<div class="per"><s>' + money(price) + ' / month</s> · ' + n + ' slot' + (n === 1 ? '' : 's') + '</div>' + split
    + '<div class="promo-line"><span>🎟️ ' + esc(draft.promo.code) + '</span><b>−' + money(promoDiscount()) + '</b></div>'
    + '<p>' + (promoFree() ? 'Then ' + money(price) + ' a month if you keep it. Nothing renews by itself.' : 'Then ' + money(price) + ' a month. ' + (autoCrypto() ? 'Review first, then pay with crypto. Setup requires payment confirmation and available accounts.' : 'You only pay after we confirm everything with you on Discord.')) + '</p></aside>';
  return '<aside class="summary' + (trial ? ' trial-summary' : '') + '"><span class="eyebrow">Your plan</span>'
    + '<div class="total">' + (trial ? 'Free' : n ? money(price) : '—') + '<small>' + (trial ? ' · ' + (cat.trial_days || 7) + ' days' : n ? ' / month' : '') + '</small></div>'
    + '<div class="per">' + (n ? n + ' slot' + (n === 1 ? '' : 's') + (trial ? '' : ' · ' + money(Math.round(price / n)) + ' each') : trial ? 'Pick a bot to start' : 'Pick a bot to see your price') + '</div>' + split
    + (draft.target && !trial && n !== draft.target ? '<p class="hint">You chose the ' + draft.target + '-slot plan. You have ' + n + ' so far' + (n < draft.target ? (laterAllowed() ? '. <button type="button" class="link" data-action="spare-fill">Keep the other ' + (draft.target - n) + ' for later</button>' : ' — add more bots or servers.') : '.') + '</p>' : '')
    + '<p>' + (trial ? 'One bot on one server, free for ' + (cat.trial_days || 7) + ' days. No automatic charge afterwards.' : 'Monthly price in USD. ' + (autoCrypto() ? 'Review first, then pay with crypto. Setup requires payment confirmation and available accounts.' : draft.method === 'patreon' && cat?.patreon_connect ? 'PayPal or card via Patreon. Review your plan before subscribing.' : 'You only pay after we confirm everything with you on Discord.')) + '</p></aside>';
}
// Joins usually land within a second of each other. Show them one by one: 0/2 → 1/2 → 2/2, then the next step.
const joinShown = {}, joinHold = {}, joinWatched = new Set(); let joinTimer = null;
function trackJoins(r) {
  (r.setups || [r]).forEach((_, i) => {
    const v = (r.prepared || []).find(p => p.slot === i)?.server, w = v?.setup, key = r.id + ':' + i;
    if (!v) { joinWatched.add(key); return; }
    if (!w?.total || v.id in joinShown) return;
    // Seen from the start (or while joining): count up from what was shown. Opened later: no replay.
    joinShown[v.id] = joinWatched.has(key) ? 0 : w.stage === 'joining' ? w.joined : w.total;
  });
  const behind = (r.prepared || []).some(p => p.server?.setup?.total && joinShown[p.server.id] < p.server.setup.joined);
  if (behind && !joinTimer && !matchMedia('(prefers-reduced-motion: reduce)').matches) joinTimer = setInterval(stepJoins, 800);
  else if (behind && !joinTimer) for (const p of r.prepared || []) if (p.server?.setup) joinShown[p.server.id] = p.server.setup.joined;
}
function stepJoins() {
  let moving = false;
  for (const p of saved?.prepared || []) {
    const v = p.server, w = v?.setup; if (!w?.total || !(v.id in joinShown)) continue;
    if (joinShown[v.id] < w.joined) { joinShown[v.id]++; moving = true; if (joinShown[v.id] >= w.total && w.stage !== 'joining') { joinHold[v.id] = Date.now() + 1100; setTimeout(render, 1150); } }
  }
  if (!moving) { clearInterval(joinTimer); joinTimer = null; }
  render();
}
function laterCard(r) {
  const done = r.status === 'completed' || (r.payment?.verified && r.payment.available >= r.payment.remaining + r.spare), n = r.spare;
  return '<section class="progress-card later-card"><div class="progress-head"><strong>' + n + ' slot' + (n === 1 ? '' : 's') + ' for later</strong><span>No server yet</span></div>'
    + '<h3>' + (done ? '✓ Ready on your dashboard' : waitingPay(r) ? 'Waiting for your payment' : 'Waiting for payment confirmation') + '</h3>'
    + '<p>' + (done ? 'Add a server from your dashboard when accounts are available.' : 'Once payment is confirmed, ' + (n === 1 ? 'this slot shows' : 'these slots show') + ' on your dashboard, ready for servers.') + '</p>'
    + stockNotice(n)
    + (done ? (cat.restocking ? '<div class="actions"><a class="button primary" href="/dashboard">View my slots</a></div>' : '<div class="actions"><a class="button primary" href="/purchase">Add a server</a></div>') : '') + '</section>';
}
// Live setup progress for each bumper: request -> accounts join -> channel & permissions -> bumping.
function cooldownTime(until){
  const left=Math.ceil((until-Date.now())/1000);
  if(left<=0)return 'Checking schedule';
  if(left<60)return left+'s';
  const minutes=Math.floor(left/60);
  return (minutes>=60?Math.floor(minutes/60)+'h ':'')+(minutes%60)+'m';
}
function progressView(r) {
  trackJoins(r);
  const rows = (r.setups || [r]).map((a, i) => ({a, prepared: (r.prepared || []).find(p => p.slot === i)}));
  return '<div class="progress-list">' + rows.map(({a, prepared}) => {
    const v = prepared?.server, w = v?.setup, trial = r.method === 'trial';
    let step = 0, title, text = '', actions = '', block = '';
    const jn = v && w?.total && v.id in joinShown ? Math.min(joinShown[v.id], w.joined) : w?.joined, replay = v && w?.total && !['joining', 'approve'].includes(w.stage) && (jn < w.total || joinHold[v.id] > Date.now());
    if (prepared?.server_id===null && !v) {
      return '<section class="progress-card"><strong>'+esc(a.name || 'Server')+'</strong><h3>Setup removed</h3><p>This setup will not restart automatically.</p><a class="button" href="/dashboard">Open dashboard</a></section>';
    }
    if(!v && (r.paid_at||r.payment?.verified) && r.payment?.code==='paused'){
      title='Service is paused';text='Review your billing status before continuing setup. Your order is saved.';
      actions='<a class="button" href="/billing">Review billing</a>';
    }
    else if(!v && (r.paid_at||r.payment?.verified) && r.updated_at && Date.now()-r.updated_at>=10*60000 && !waitingPay(r)){
      title='Setup is taking longer than expected';text='Your order is saved. Please do not pay again. If you need help, share your order reference with support.';
      actions='<a class="button" href="/dashboard">Open dashboard</a><a class="button" href="'+esc(cat.support)+'" target="_blank" rel="noopener noreferrer">Get support</a>';
    }
    else if (!v && r.method === 'patreon' && cat?.patreon_connect && !['closed', 'completed'].includes(r.status)) { title = r.payment?.verified ? '<span class="spinner" aria-hidden="true"></span>Getting your setup ready…' : 'Waiting for your Patreon payment'; text = r.payment?.verified ? 'Patreon payment received. This usually takes a moment.' : 'Setup starts by itself as soon as Patreon confirms it.'; }
    else if (!v && r.autopay) { title = r.paid_at ? '<span class="spinner" aria-hidden="true"></span>Getting your setup ready…' : 'Waiting for your payment'; text = r.paid_at ? 'Payment received. This usually takes a moment.' : 'Setup starts by itself as soon as your crypto payment confirms.'; }
    else if (!v) { title = r.method === 'slot' || r.method === 'promo' || trial ? '<span class="spinner" aria-hidden="true"></span>' + (trial ? 'Approving your free trial…' : 'Getting your setup ready…') : 'Waiting for payment confirmation'; text = trial || r.method === 'slot' || r.method === 'promo' ? 'This usually takes a moment.' : 'Our team confirms your payment with you on Discord.'; }
    else if (['account_attention','restocking'].includes(w?.stage)) {step=1;block=setupNotice(v,w);}
    else if (['listing','command','rejoin'].includes(w?.stage)) {
      step=w.stage==='rejoin'?1:2;
      title={listing:'Check your DISBOARD listing',command:'Check command access',rejoin:'An account left your server'}[w.stage];
      text='Open this server on the dashboard to review the next step. Your setup is saved.';
      actions='<a class="button primary" href="/dashboard">Open dashboard →</a>';
    }
    else if (['choose', 'add_bot'].includes(w?.stage)) { step = 1; block = joinStep(v, w); }
    else if (w?.stage === 'invite') { step = 1; title = w.expired ? 'Your invite link stopped working' : 'We need an invite link'; text = w.expired ? 'The invite we have expired or was deleted. Open your dashboard and add a new one so Bumpy’s bot can add the bump accounts.' : 'Open your dashboard and add an invite link to your server so Bumpy’s bot can add the bump accounts.'; actions = '<a class="button" href="/dashboard">Open dashboard</a>'; }
    else if (w?.stage === 'approve') { step = 1; title = 'Approve Bumpy’s join requests'; text = 'Your server approves new members by hand. Bumpy sent join applications for its bump accounts: approve them in Discord under Server Settings → Members → Join Requests. Setup finishes by itself afterwards.'; actions = '<a class="button" href="/dashboard">Open dashboard</a>'; }
    else if (w?.stage === 'joining' || replay) { step = 1; title = jn >= w.total ? '✓ All ' + w.total + ' accounts joined' : '<span class="dots">Adding the bump accounts</span> ' + jn + ' of ' + w.total; text = '<div class="join-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + w.total + '" aria-valuenow="' + jn + '"><span data-from="' + Math.round(100 * Math.max(0, jn - 1) / Math.max(1, w.total)) + '" data-width="' + Math.round(100 * jn / Math.max(1, w.total)) + '"></span></div>' + (jn >= w.total ? 'Next: checking your bump channel.' : (w.via === 'bot' ? 'Bumpy’s bot is adding the bump accounts now. This usually takes under a minute.' : 'Bumpy is preparing the accounts. You can return here to check progress.') + joinOffer(v, w)); }
    else if (['detecting', 'channel_found', 'channel'].includes(w?.stage)) { step = 2; block = channelStep(v, w); }
    else if (w?.stage === 'bot_missing') { step = 2; title = 'Add ' + esc(w.bot_name || 'the bump bot') + ' to your server';
      text = w.bot === 'custom' ? esc(w.bot_name || 'The bump bot') + ' isn’t in your server yet, so there is nothing to bump with. Add it (you need to be a server admin), then check again. Bumpy also checks again on its own every few hours.' : 'DISBOARD isn’t in your server yet, so there is nothing to bump. Add DISBOARD to your server (you need to be a server admin), then check again. Bumpy also checks again on its own every few hours.';
      actions = (w.bot_url ? '<a class="button primary" href="' + esc(w.bot_url) + '" target="_blank" rel="noopener noreferrer">Add ' + esc(w.bot_name || 'the bot') + ' ↗</a>' : '') + '<button data-check="' + v.id + '">Check again</button>'; }
    else if (w?.stage === 'permissions') { step = 2; title = 'Give the accounts access to your bump channel';
      text = 'These accounts can’t use ' + (v.channel_name ? '#' + esc(v.channel_name) : 'your bump channel') + ' yet: <strong>' + (w.problems || w.accounts).map(x => esc(x.name)).join(', ') + '</strong>. Allow them: <strong>' + w.needed.join(', ') + '</strong>.'
        + '<details><summary>How to do it</summary><ul><li><strong>Private channel:</strong> Edit Channel → Permissions → Add members or roles → pick each account → allow the permissions → Save.</li><li><strong>Public channel:</strong> make sure @everyone or the accounts’ role isn’t denied those permissions on the channel or its category.</li><li><strong>Verification step:</strong> give the accounts your verified or member role, then check again.</li><li><strong>Command access:</strong> Server Settings → Integrations → DISBOARD → allow /bump in that channel.</li></ul></details>';
      actions = '<button class="primary" data-check="' + v.id + '">Check again</button><a class="button" href="/dashboard">Use a different channel</a>'; }
    else if (w?.stage === 'checking') { step = 2; title = '<span class="spinner" aria-hidden="true"></span>Checking…'; text = (w.by_bot ? 'Bumpy’s bot is giving the bump accounts access to your bump channel, then making sure they can use ' : 'Making sure the bump accounts can see your channel and use ') + esc(presetName(a.bumper).split(' ·')[0]) + ' there. This takes a few seconds.' + (w.by_bot ? ' Nothing for you to do.' : ''); }
    else if(v.active && !v.activation && !v.custom && !w && v.cooldown_until>Date.now() && ['scheduled','cooldown'].includes(v.state)){
      step=3;
      const until=Number(v.cooldown_until);
      title='Setup ready';
      text='This server was bumped recently. Bumpy will take over automatically.';
      block='<h3>'+title+'</h3><p>'+text+'</p><div class="first-wait"><span>DISBOARD cooldown</span><strong data-first-wait="'+until+'">'+cooldownTime(until)+'</strong></div><p class="hint">Spacing and random delay can add time after the cooldown. You can close this page.</p>';
      actions='<a class="button" href="/dashboard">Open dashboard</a>';
    }
    else if (v.active && r.status==='completed' && !v.activation){
      step=3;title='Setup enabled';text='Check recent activity on your dashboard for the latest result.';
      actions='<a class="button" href="/dashboard">Open dashboard</a>';
    }
    else if (v.active) {
      step = v.activation ? 4 : 3;
      if(v.state==='retry'||v.state==='blocked'){
        step=3;
        title=v.state==='retry'?'Waiting to retry':'Setup needs attention';
        text=v.state==='retry'?'Bumpy will retry automatically. Your setup is saved.':'Open Health on your server card for the next step.';
      } else if(v.activation==='confirmed'){
        title='First bump confirmed';
        text='DISBOARD confirmed a bump from Bumpy. Follow the next one on your dashboard.';
      } else if(v.activation==='sent'){
        title='First command sent';
        text='Check the reply in Discord. This bot does not report success to Bumpy.';
      } else {
        title=v.custom?'Waiting for the first command':'Waiting for the first bump';
        text='Setup checks passed. Timing and cooldowns still apply. You can close this page and follow progress on your dashboard.';
      }
      actions='<a class="button" href="/dashboard">Open dashboard</a>';
    }
    else { step = 2; title = 'Setup paused'; text = esc(v.detail || 'Check your server card for the next step.'); actions = '<a class="button" href="/dashboard">Open dashboard</a>'; }
    const steps = ['Request', 'Accounts join', 'Channel & permissions', v?.custom?'First command':'First bump'].map((x, i) => '<li class="' + (i < step ? 'done' : i === step ? 'current' : '') + '">' + x + '</li>').join('');
    if(r.status==='completed'&&v?.active&&v.activation&&!w&&v.state==='scheduled')actions='';
    return '<section class="progress-card"><div class="progress-head"><strong>' + esc(v?.name || a.name || a.invite || 'Your server') + '</strong><span>' + esc(presetName(a.bumper)) + '</span></div><ol class="progress-steps">' + steps + '</ol>' + (block || '<h3>' + title + '</h3><p>' + text + '</p>') + (actions ? '<div class="actions">' + actions + '</div>' : '') + '</section>';
  }).join('') + (r.spare ? laterCard(r) : '') + '</div>';
}
function cryptoCard(r) {
  const c = r.crypto || {}, until = c.expires_at ? new Date(c.expires_at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) : '';
  if (r.paid_at) return '<p class="pay-state ok">✓ Payment received' + (c.payer_currency ? ' in ' + esc(c.payer_currency) : '') + '. ' + (r.status === 'completed' && !(r.setups || []).length ? 'Your slots are ready.' : 'Setup has started.') + '</p>';
  if (c.status === 'confirming') return '<div class="pay-state"><h3><span class="spinner" aria-hidden="true"></span>Payment seen. Confirming on the blockchain…</h3><p>This usually takes a few minutes, sometimes longer for Bitcoin. You can close this page; setup starts by itself.</p></div>';
  if (c.status === 'partial' && c.url) return '<div class="pay-state warn"><h3>Part of the payment arrived</h3><p>Open the payment page to send the rest' + (until ? ' before ' + esc(until) : '') + '. Setup starts once the full amount arrives.</p><div class="actions"><a class="button primary" href="' + esc(c.url) + '">Send the rest →</a></div></div>';
  if (c.status === 'locked') return '<div class="pay-state warn"><h3>Your payment is being checked</h3><p>The payment service is reviewing this payment. Our team follows up with you on Discord.</p></div>';
  if (c.status === 'waiting' && c.url) return '<div class="pay-state"><h3>Finish your payment</h3><p>Pay ' + money(c.amount_cents) + ' plus fees on the Heleket checkout page' + (until ? '. It stays open until ' + esc(until) : '') + '. This page updates by itself once you’ve paid.</p><div class="actions"><a class="button primary" href="' + esc(c.url) + '">Open payment page →</a></div></div>';
  return '<div class="pay-state"><h3>' + (c.status === 'expired' ? 'Your payment page expired' : c.status === 'failed' ? 'That payment didn’t go through' : 'Pay with crypto') + '</h3><p>' + (c.status ? 'No money was taken for it. Make a new payment page; the price stays the same.' : 'Pay ' + money(r.amount_cents) + ' with USDT, BTC, SOL, LTC or another coin. Setup starts by itself as soon as it confirms.') + '</p>' + feeNote() + '<div class="actions"><button class="primary" data-action="crypto-pay" data-id="' + esc(r.id) + '">' + (c.status ? 'Make a new payment page' : 'Pay with crypto') + ' →</button></div></div>';
}
// A Patreon plan button. Not connected yet: it connects Patreon first and comes back here; connected: it opens Patreon.
function patreonPay(p, back, label) {
  if (cat.patreon_connect && !user?.patreon_connected) return '<a class="button primary" href="/api/auth/patreon/start?return_to=' + encodeURIComponent(back) + '">' + esc(label) + '</a>';
  return '<a class="button primary" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + ' ↗</a>';
}
// "Get more slots": what to do next with Patreon.
function patreonNext(plans) {
  if (!user?.patreon_connected) return '<p class="hint">Paying with PayPal or card? Bumpy first connects your Patreon account (one click), so your payment links to you automatically.</p>';
  const pick = plans.find(p => p.slots === pickedTier);
  if (pick) return '<div class="pay-state ok"><h3>✓ Patreon connected. Last step: join the ' + pick.slots + '-slot plan</h3><p>' + money(pick.cents) + ' a month with PayPal or card on Patreon. Bumpy adds your slots by itself as soon as Patreon confirms it.</p><div class="actions"><a class="button primary" href="' + esc(pick.url) + '" target="_blank" rel="noopener noreferrer">Continue to Patreon ↗</a></div></div>';
  return patreonStep('/purchase?more=1');
}
// Connect Patreon: done, or a button that comes back to this page.
function patreonStep(back, heading = 'Connect your Patreon account') {
  if (user?.patreon_connected) return '<p class="pay-state ok">✓ Patreon connected as ' + esc(user.patreon_name || 'your account') + '. Pay on Patreon and Bumpy adds your slots by itself, usually within a few minutes.</p>';
  return '<div class="pay-state"><h3>' + esc(heading) + '</h3><p>One click, so Bumpy can match your Patreon payment to this account automatically. Bumpy only sees your Patreon name, never your payment details.</p><div class="actions"><a class="button primary" href="/api/auth/patreon/start?return_to=' + encodeURIComponent(back) + '">Connect Patreon</a></div></div>';
}
// A Patreon order once Patreon confirmed the payment: setup is under way.
function patreonPaid(r) {
  return '<section class="form-card success"><div class="success-mark">✓</div><span class="eyebrow">Payment received</span><h1>' + ((r.setups || []).length ? 'Setting up your server.' : 'Your slots are ready.') + '</h1>'
    + '<p class="pay-state ok">✓ Patreon payment received' + (user?.patreon_name ? ' from ' + esc(user.patreon_name) : '') + '. ' + ((r.setups || []).length ? 'Setup has started.' : 'Add a server whenever you’re ready.') + '</p>'
    // Paid for a smaller plan than this order needs: say what's missing instead of waiting forever.
    + (r.payment && r.payment.remaining > r.payment.available ? '<div class="pay-state warn"><h3>Your Patreon plan is too small for this order</h3><p>It covers ' + r.payment.slots + ' slot' + (r.payment.slots === 1 ? '' : 's') + ', so ' + (r.payment.remaining - r.payment.available) + ' bot' + (r.payment.remaining - r.payment.available === 1 ? '' : 's') + ' in this order can’t start yet. Choose a bigger plan on Patreon and ' + (r.payment.remaining - r.payment.available === 1 ? 'it starts by itself' : 'they start by themselves') + '.</p><div class="actions"><a class="button primary" href="/purchase?more=1">Get more slots →</a></div></div>' : '')
    + progressView(r)
    + '<p class="hint">Need help? <a href="' + esc(cat.support) + '" target="_blank" rel="noopener noreferrer">Ask our team on Discord</a> · Request reference: <code>' + esc(r.id) + '</code></p>'
    + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a></div></section>';
}
// A Patreon order: connect Patreon, join the plan, Bumpy does the rest.
function patreonOrder(r) {
  const plan = (cat.plans || []).filter(p => p.slots >= r.count).sort((a, b) => a.slots - b.slots)[0];
  return '<section class="form-card success"><span class="eyebrow">Almost done</span><h1>Pay on Patreon <span>to start.</span></h1>'
    + patreonStep('/purchase?paid=' + r.id, 'Step 1 · Connect your Patreon account')
    + (plan ? '<div class="pay-state"><h3>' + (user?.patreon_connected ? '' : 'Step 2 · ') + 'Join the ' + plan.slots + '-slot plan on Patreon</h3><p>' + money(plan.cents) + ' a month' + (plan.slots > r.count ? ', which covers your ' + r.count + ' bumper' + (r.count === 1 ? '' : 's') + ' with room for more' : '') + '. Pay with PayPal or card on Patreon; it renews by itself.</p><div class="actions">' + patreonPay(plan, '/purchase?paid=' + r.id, 'Join on Patreon') + '</div></div>' : '<p class="pay-state warn">PayPal or card plans go up to ' + maxTier() + ' slots. Ask our team on Discord, or start a new order with crypto.</p>')
    + '<p>Bumpy sets everything up as soon as Patreon confirms the payment. You can close this page; your dashboard shows each step.</p>'
    + progressView(r)
    + '<p class="hint">Need help? <a href="' + esc(cat.support) + '" target="_blank" rel="noopener noreferrer">Ask our team on Discord</a> · Request reference: <code>' + esc(r.id) + '</code></p>'
    + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a></div></section>';
}
function successView(r) {
  const waiting=r.status==='in_progress' && r.setups?.length && r.prepared?.length===r.setups.length &&
    r.prepared.every(p=>p.server?.active&&p.server.cooldown_until>Date.now()&&!p.server.setup);
  if(waiting&&!waitingPay(r)&&!['review','partial','underpaid'].includes(r.crypto?.status)&&
    (r.method==='trial'||r.method==='slot'||r.method==='promo'||r.paid_at||r.payment?.verified)){
    return '<section class="form-card success"><span class="eyebrow">'+(r.method==='trial'?'Free trial':'Setup progress')+'</span><h1>Waiting for DISBOARD</h1>'+progressView(r)+'</section>';
  }
  if(r.status==='completed' && r.setups?.length){
    return '<section class="form-card success"><span class="eyebrow">'+(r.method==='trial'?'Free trial':'Order history')+'</span><h1>Setup summary</h1>'+progressView(r)+'<div class="actions"><a class="button primary" href="/dashboard">Dashboard</a><button data-action="new">New order</button></div></section>';
  }
  if (r.method === 'patreon' && cat.patreon_connect && !['closed', 'completed'].includes(r.status)) return r.payment?.verified ? patreonPaid(r) : patreonOrder(r);
  if (r.autopay && !r.paid_at && r.status === 'closed') return '<section class="form-card success"><span class="eyebrow">Order closed</span><h1>This order wasn’t paid.</h1><p>It was closed without a payment, so nothing was charged. Unpaid crypto orders close by themselves after 3 days. Start a new order whenever you’re ready.</p><div class="actions"><button class="primary" data-action="new">Start a new order</button><a class="button" href="/dashboard">My dashboard</a></div></section>';
  if (r.autopay) return '<section class="form-card success">' + (r.paid_at ? '<div class="success-mark">✓</div><span class="eyebrow">Payment received</span><h1>' + ((r.setups || []).length ? 'Setting up your server.' : 'Your slots are ready.') + '</h1>' : '<span class="eyebrow">Almost done</span><h1>Pay with crypto <span>to start.</span></h1>')
    + cryptoCard(r) + progressView(r)
    + '<p class="hint">Need help? <a href="' + esc(cat.support) + '" target="_blank" rel="noopener noreferrer">Ask our team on Discord</a> · Request reference: <code>' + esc(r.id) + '</code></p>'
    + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a>' + (r.paid_at ? '<button data-action="new">Start another request</button>' : '') + '</div></section>';
  if (r.status === 'closed') return '<section class="form-card success"><span class="eyebrow">Order closed</span><h1>This order is closed.</h1><p>' + (r.method === 'patreon' ? 'The Patreon payment didn’t arrive within 3 days, so it was closed and nothing was charged. If you join on Patreon later, your slots show on your dashboard, where you add servers.' : 'Nothing more happens with this order. Your dashboard shows your servers and slots.') + '</p><div class="actions"><a class="button" href="/dashboard">My dashboard</a><button class="primary" data-action="new">Start a new order</button></div></section>';
  if (r.status === 'completed' && !r.autopay && !['slot', 'promo', 'trial'].includes(r.method)) return '<section class="form-card success"><div class="success-mark">✓</div><span class="eyebrow">All set</span><h1>This order is done.</h1><p>Everything in it is set up. Your dashboard shows your servers and slots.</p>' + progressView(r) + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a><button data-action="new">Start another order</button></div></section>';
  if (r.method === 'trial') return '<section class="form-card success"><div class="success-mark">✓</div><span class="eyebrow">Free trial</span><h1>Setting up your trial.</h1><p>Bumpy is setting it up now. You can close this page; your dashboard shows each step.</p>' + progressView(r) + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a></div></section>';
  if (r.method === 'slot' || r.method === 'promo') return '<section class="form-card success"><div class="success-mark">✓</div><span class="eyebrow">Server added</span><h1>Setting up your server.</h1><p>Bumpy is setting it up now. You can close this page; your dashboard shows each step.</p>' + progressView(r) + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a><button data-action="new">Add another server</button></div></section>';
  return '<section class="form-card success"><div class="success-mark">✓</div><span class="eyebrow">Request sent</span><h1>Let’s finish on Discord.</h1>'
    + (['underpaid', 'review'].includes(r.crypto?.status) ? '<p class="pay-state warn">' + (r.crypto.status === 'underpaid' ? 'Your crypto payment was less than the price, so nothing was added yet. Contact Discord support before sending more.' : 'Your payment needs review. Please don’t pay again.') + '</p>' : '')
    + '<p>Share your request reference with Discord support so we can find your order.</p>'
    + progressView(r)
    + '<a class="button discord" href="' + cat.support + '" target="_blank" rel="noopener noreferrer">' + discordIcon + ' Contact Discord support ↗</a>'
    + '<p class="hint">Request reference: <code>' + esc(r.id) + '</code></p>'
    + '<div class="actions"><a class="button" href="/dashboard">My dashboard</a><button data-action="new">Start another request</button></div></section>';
}
let lastView = '', enterTimer = null, justPicked = '';
const refreshUser = async () => { try { const s = await api('/api/setup/session'); user = s.user; } catch {} render(); };
function render() {
  if (!cat) return;
  if ((resumeId||wantMore) && user?.role !== 'customer') {
    const signIn = (resumeId?'<h1>Continue your checkout</h1><p>Sign in with the account that saved this request.</p>':'<h1>Sign in to choose your plan</h1><p>Use the account you used for your trial.</p>')
      + (cat.discord.configured ? '<a class="button discord" href="/api/auth/discord/start?return_to='+(resumeId?encodeURIComponent('/purchase?resume='+encodeURIComponent(resumeId)):'%2Fpurchase%3Fmore%3D1')+'">Continue with Discord</a>' : '')
      + '<form id="account-form" class="fields"><label>Username<input name="username" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button class="primary">Sign in</button></form>';
    root.innerHTML = '<section class="form-card">' + (user ? '<p>Open this email using your customer account.</p><a href="/dashboard">Open dashboard</a>' : signIn) + (error ? '<p role="alert">'+esc(error)+'</p>' : '') + '</section>';
    return;
  }
  if (window.EmailGate && user?.role === 'customer') EmailGate.check(user, refreshUser);
  const view = saved ? 'saved:' + saved.id : mode() + ':' + stage;
  if (view !== lastView) { lastView = view; root.classList.add('enter'); clearTimeout(enterTimer); enterTimer = setTimeout(() => root.classList.remove('enter'), 1100); }
  setTimeout(() => { justPicked = ''; draft.servers.forEach(s => delete s.justFound); }, 0);
  if (saved) { root.innerHTML = successView(saved); return; }
  if (!laterAllowed() && !draft.servers.length) draft.servers.push(newServer());
  if (draft.method === 'patreon' && patreonOver()) draft.method = cat.crypto_auto ? 'crypto' : 'bank';
  document.title = (mode() === 'more' ? 'Get more slots' : mode() === 'setup' ? 'Set up a server' : draft.method === 'trial' ? 'Free trial' : 'Get started') + ' · Bumpy';
  if (mode() === 'more') { if(upgradeInfo?.reactivate)document.title='Reactivate your subscription · Bumpy'; root.innerHTML = moreView(); return; }
  if (mode() === 'setup') {
    root.innerHTML = '<div class="intro"><span class="eyebrow">Your free slots</span><h1>' + (fromServer ? 'Add a bot to <span>' + esc(fromServer.name || 'your server') + '.</span>' : 'Set up <span>a server.</span>') + '</h1><p>' + (fromServer ? 'Pick the bot to add. The bump accounts already in this server are reused, so it starts in minutes.' : 'Paste your server invite and pick the bots. Bumpy does the rest.') + '</p></div>'
      + '<div class="layout"><section class="form-card">' + (error ? '<p class="error" role="alert">' + esc(error) + '</p>' : '') + setupView() + '</section>' + setupSummary() + '</div>';
    if (busy) root.querySelectorAll('button').forEach(b => b.disabled = true);
    return;
  }
  if(user?.role!=='admin'){
    window.trackCheckout?.('checkout_open');
    if(count())window.trackCheckout?.('checkout_configured');
    if(stage==='review')window.trackCheckout?.('checkout_review');
  }
  root.innerHTML = '<div class="intro"><span class="eyebrow">' + (draft.method === 'trial' ? 'Free trial' : 'Get started') + '</span><h1>' + (draft.method === 'trial' ? 'Try Bumpy <span>free.</span>' : 'Build your <span>plan.</span>') + '</h1><p>' + (draft.method === 'trial' ? 'One bot on one server for 7 days. No card required.' : freeSlots() ? 'Paste your server invite, pick the bots, and Bumpy sets it up for you.' : 'Choose one bot per slot. Add your server now or save slots for later.') + '</p></div>'
    + '<div class="layout"><section class="form-card">' + (error ? '<p class="error" role="alert">' + esc(error) + '</p>' : '')
    + checkoutSteps() + (stage === 'build' ? buildView() : stage === 'account' ? accountView() : reviewView()) + '</section>' + summaryView() + '</div>'
    + (user && history.length ? '<section class="history"><h2>Your recent requests</h2>' + history.slice(0, 5).map(r => '<article><div><strong>' + esc(r.name || 'Server request') + '</strong><small>' + r.count + ' slot' + (r.count === 1 ? '' : 's') + ' · ' + esc(methodLabel(r.method)) + ' · ' + esc(waitingPay(r) ? 'waiting for payment' : r.status.replace('_', ' ')) + '</small></div><button data-open="' + r.id + '">View</button></article>').join('') + '</section>' : '');
  if (busy) root.querySelectorAll('button').forEach(b => b.disabled = true);
}

// ---- validation ----
function validate() {
  const bulk=root.querySelector('#bulk-count');
  if(bulk&&!bulk.checkValidity())throw new Error('Enter a whole number of slots within the displayed limit.');
  const n = total(), later = spare(), all = n + later, trial = draft.method === 'trial', seen = new Set();
  if (!all) throw new Error(laterAllowed() ? 'Pick a bot to bump, or add slots for later.' : 'Pick at least one bot to bump.');
  if (all > maxOrder()) throw new Error('Choose up to '+maxOrder()+' slots with this method.'+(maxOrder()===24?' Select cryptocurrency for up to 100 slots.':''));
  if ((trial || promoFree()) && !n) throw new Error((trial ? 'A free trial' : 'A free code') + ' needs a server. Paste your server invite above.');
  if (trial && n !== 1) throw new Error('A free trial covers one bot on one server.');
  if (draft.promo && promoApplies() && all > draft.promo.max_bumpers) throw new Error('Your code covers up to ' + draft.promo.max_bumpers + ' bot' + (draft.promo.max_bumpers === 1 ? '' : 's') + '. Remove some, or remove the code.');
  if (draft.method === 'slot' && n > freeSlots()) throw new Error(freeSlots() ? 'You have ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') + '. Remove a bot, or choose a payment method.' : 'You have no free slots right now. Choose a payment method.');
  draft.servers.forEach((s, i) => {
    if (later && blank(s)) return; // an empty server box is fine when buying slots for later
    const which = draft.servers.length > 1 ? ' for server ' + (i + 1) : '';
    if (!s.bots.length) throw new Error('Pick a bot' + which + ', or remove that server.');
    if (s.lookup === 'loading') throw new Error('Still looking up your server. Try again in a moment.');
    if (!s.guild_id) throw new Error(trial || s.lookup !== 'error' ? 'Paste your server invite link and press Find' + which + '.' : 'Enter the server ID' + which + '.');
    if (!/^\d{15,22}$/.test(s.guild_id)) throw new Error('Check the server ID' + which + '.');
    if (s.channel_id && !/^\d{15,22}$/.test(s.channel_id)) throw new Error('Check the bump channel ID' + which + ', or leave it empty.');
    if (seen.has(s.guild_id)) throw new Error('A server is listed twice. Add more bots to the first one instead.');
    seen.add(s.guild_id);
    for (const b of s.bots) if (b.preset === 'custom' && !/^\d{15,22}$/.test(b.application_id || '')) throw new Error('Enter the application ID of your other bot' + which + '.');
  });
}

// ---- events ----
root.addEventListener('input', e => {
  if (e.target.matches?.('[data-custom-range]')) { syncOffer(e.target); return; }
  const t = e.target;
  if (t.closest('#account-form,#trial-reminder')) return;
  if (t.dataset.s !== undefined) {
    const s = draft.servers[Number(t.dataset.s)];
    if (t.dataset.b !== undefined) s.bots[Number(t.dataset.b)][t.dataset.f] = t.value;
    else if (t.dataset.f === 'verification_required') s.verification_required = t.value === 'true';
    else {
      s[t.dataset.f] = t.dataset.f === 'channel_id' ? channelId(t.value) : t.value;
      if (t.dataset.f === 'invite') { s.lookup = 'idle'; s.guild_id = ''; s.name = ''; s.icon = ''; s.members = null; }
    }
    remember(); return;
  }
  if(t.name==='checkoutReminder')checkoutReminder=t.checked;
  if (t.name === 'discord_contact' || t.name === 'notes') { draft[t.name] = t.value; remember(); }
  if (t.id === 'promo-code') { draft.promoInput = t.value; promoError = ''; remember(); }
});
root.addEventListener('change', e => {
  const t = e.target;
  if (t.matches?.('[data-custom-range]')) { syncOffer(t); return; }
  if (t.dataset.f === 'invite' && t.value.trim()) { lookup(Number(t.dataset.s)); return; }
  if (t.tagName === 'SELECT' && t.dataset.s !== undefined) render();
});
root.addEventListener('paste', e => { const t = e.target; if (t.dataset?.f === 'invite') setTimeout(() => lookup(Number(t.dataset.s)), 0); });
root.addEventListener('keydown', e => { const t = e.target; if (e.key === 'Enter' && t.dataset?.f === 'invite') { e.preventDefault(); lookup(Number(t.dataset.s)); } if (e.key === 'Enter' && t.id === 'promo-code') { e.preventDefault(); root.querySelector('[data-action="promo-apply"]')?.click(); } });
root.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b || b.closest('#trial-reminder,#account-form') || busy) return;
  if(['custom-up','custom-down'].includes(b.dataset.action)){
    const range=b.closest('.custom-plan').querySelector('[data-custom-range]');
    range.value=Number(range.value)+(b.dataset.action==='custom-up'?1:-1);
    syncOffer(range);
    if(b.disabled)range.focus({preventScroll:true});
    return;
  }
  error = '';
  try {
    if (b.dataset.find !== undefined) { await lookup(Number(b.dataset.find)); return; }
    if (b.dataset.setChannel) { const field = root.querySelector('[data-channel-for="' + b.dataset.setChannel + '"]'), id = channelId(field?.value || ''); if (!/^\d{15,22}$/.test(id)) { toast('Paste the channel link or ID from Discord.'); return; } busy = true; await api('/api/servers/' + b.dataset.setChannel + '/channel', 'POST', {channel_id: id}); toast('Checking the channel now…'); watchCheck(); return; }
    if (b.dataset.check) { busy = true; await api('/api/servers/' + b.dataset.check + '/diagnostics', 'POST', {resume: true}); toast('Checking now…'); watchCheck(); return; }
    if (b.dataset.bot) {
      const s = draft.servers[Number(b.dataset.s)], meta = BOTS.find(x => x.key === b.dataset.bot), at = s.bots.findIndex(x => botFor(x.preset).key === meta.key);
      justPicked = b.dataset.s + ':' + meta.key;
      if (at >= 0) s.bots.splice(at, 1);
      else {
        const swapped = meta.family && s.bots.some(x => botFor(x.preset).family === meta.family);
        if (draft.method === 'trial') { draft.servers.forEach(x => x.bots = []); }
        else if (draft.method === 'slot' && !swapped && total() >= freeSlots()) throw new Error('You have ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') + ', and ' + (freeSlots() === 1 ? 'it is' : 'they are all') + ' picked. Get more slots to add more.');
        else if (total() >= maxOrder()) throw new Error('Choose up to '+maxOrder()+' slots with this method.'+(maxOrder()===24?' Select cryptocurrency for up to 100 slots.':''));
        if (meta.family) s.bots = s.bots.filter(x => botFor(x.preset).family !== meta.family);
        s.bots.push({preset: meta.preset, application_id: '', command_name: 'bump', interval_minutes: 120});
      }
    } else if (b.dataset.remove !== undefined) draft.servers.splice(Number(b.dataset.remove), 1);
    else if (b.dataset.method) {
      if (!['crypto','trial'].includes(b.dataset.method) && count()>(b.dataset.method==='patreon'?patreonLimit():cat.prices.length)) throw new Error('Choose a smaller plan before switching payment methods.');
      if(b.dataset.method==='trial' && (total()>1 || spare() || draft.servers.length>1)){
        if(!window.confirm('A trial covers one bot on one server. Keep only the first selection and remove the other slots?'))return;
        const first=draft.servers.find(s=>s.bots.length)||draft.servers[0]||newServer();
        draft.servers=[{...first,bots:first.bots.slice(0,1)}];
        draft.spare=0;draft.target=0;
      }
      draft.method = b.dataset.method;
      if (draft.promo && !draft.promo.free && draft.method === 'patreon') toast('Your discount works with crypto or bank transfer. PayPal and card go through Patreon, which charges its own price.');
      if (draft.method === 'slot' && total() > freeSlots()) toast('You have ' + freeSlots() + ' free slot' + (freeSlots() === 1 ? '' : 's') + '. Remove ' + (total() - freeSlots()) + ' bot' + (total() - freeSlots() === 1 ? '' : 's') + ' so it fits.');
    } else if (b.dataset.auth) authMode = b.dataset.auth;
    else if (b.dataset.open) saved = history.find(r => r.id === b.dataset.open);
    else switch (b.dataset.action) {
      case 'email-change': if (window.EmailGate) EmailGate.open(user, refreshUser); return;
      case 'add-server': draft.servers.push(newServer()); break;
      case 'slots-only': draft.servers = []; draft.spare = Math.max(1, Math.min(maxOrder(), draft.target || Number(draft.spare) || 1)); break;
      case 'spare-up': draft.spare = Math.min(maxOrder() - total(), spare() + 1); break;
      case 'spare-down': draft.spare = Math.max(0, spare() - 1); break;
      case 'spare-fill': draft.spare = Math.max(0, Math.min(maxOrder() - total(), spare() + (draft.target - count()))); if (draft.servers.every(blank)) draft.servers = []; break;
      case 'promo-open': draft.promoOpen = true; setTimeout(() => root.querySelector('#promo-code')?.focus(), 0); break;
      case 'promo-apply': {
        const code = String(draft.promoInput || '').trim(); if (!code) { promoError = 'Enter your code.'; break; }
        busy = true; promoError = '';
        try { const r = await api('/api/promo/check', 'POST', {code, count: Math.max(1, count()), method: ['crypto', 'bank'].includes(draft.method) ? draft.method : ''}); draft.promo = r; draft.promoInput = ''; draft.promoOpen = false;
          if (r.free) draft.method = 'promo'; else { if (draft.method === 'promo' || draft.method === 'trial' || draft.method === 'slot') draft.method = 'crypto'; if (draft.method === 'patreon') { draft.method = 'crypto'; toast('Discounts work with crypto or bank transfer, so we picked crypto. You can switch to bank.'); } }
          celebratePromo(); }
        catch (err) { promoError = err.message; }
        break;
      }
      case 'promo-remove': if (draft.method === 'promo') draft.method = 'patreon'; draft.promo = null; promoError = ''; break;
      case 'add-now': {
        draft.method = 'slot'; validate(); busy = true;
        const rows = setups(), first = rows[0];
        if (!user.discord_id && !String(draft.discord_contact || '').trim()) throw new Error('Connect your Discord first (or type your Discord username) so Bumpy can message you about your server.');
        saved = await api('/api/purchase/requests', 'POST', {id: draft.id, method: 'slot', count: rows.length, name: first.name, invite: first.invite, guild_id: first.guild_id, channel_id: first.channel_id, bumper: first.bumper, discord_contact: draft.discord_contact, setups: rows});
        user.free_slots = Math.max(0, freeSlots() - rows.length); draft = fresh(); checkoutReminder=false; stage = 'build';
        break;
      }
      case 'continue':
        validate();
        if (user?.role === 'admin') throw new Error('Use a customer account to send a request. Admins review requests in the dashboard.');
        stage = user && (!['trial', 'promo'].includes(draft.method) || user.discord_id) ? 'review' : 'account';
        break;
      case 'back': stage = 'build'; break;
      case 'submit': {
        validate(); busy = true;
        const rows = setups(), first = rows[0] || {}, later = spare();
        const payNow = autoCrypto();
        saved = await api('/api/purchase/requests', 'POST', {id: draft.id, method: draft.method, checkoutReminder, count: rows.length + later, spare: later, name: first.name, invite: first.invite, guild_id: first.guild_id, channel_id: first.channel_id, bumper: first.bumper, discord_contact: draft.discord_contact, notes: draft.notes, setups: rows.map(({name, invite, guild_id, ...a}) => ({name: name || '', invite: invite || '', guild_id: guild_id || '', ...a})), ...(draft.promo && promoApplies() ? {promo_code: draft.promo.code} : {})});
        draft = fresh(); checkoutReminder=false; stage = 'build';
        window.trackCheckout?.('checkout_sent');
        if (payNow && saved.autopay) await goPay(saved.id);
        break;
      }
      case 'crypto-pay': await goPay(b.dataset.id); break;
      case 'first-crypto':
        if (firstCryptoPurchase() && lastOffers.some(o => o.n === Number(b.dataset.slots))) {
          draft = {...fresh(), servers: [], method: 'crypto', spare: Number(b.dataset.slots)};
          remember();
          location.assign('/purchase');
        }
        return;
      case 'crypto-upgrade':
        if(pendingUpgrade()||!lastOffers.some(o=>o.crypto && o.n===Number(b.dataset.slots)))return;
        busy=true;b.disabled=true;
        await goUpgrade(Number(b.dataset.slots));break;
      case 'cancel-upgrade':
        if(!confirm("Cancel this checkout in Bumpy and choose another plan? Only continue if you haven't sent crypto. The old invoice may still open. Do not pay it."))return;
        busy=true;
        try { await api('/api/billing/crypto-upgrade/cancel','POST',{id:b.dataset.id}); }
        finally { await loadUpgrade(); }
        break;
      case 'retry-upgrade':
        busy=true;
        await refreshUser();
        await loadUpgrade();
        break;
      case 'new': saved = null; draft = fresh(); checkoutReminder=false; stage = 'build'; break;
    }
    remember();
  } catch (err) { error = err.message; toast(err.message); }
  finally { busy = false; render(); }
});
root.addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  busy = true; error = '';
  const form = e.target;
  if(form.id==='trial-reminder'){
    const button=form.querySelector('button');
    button.disabled=true;
    try{
      const response=await api('/api/trial-waitlist','POST',{email:form.elements.email.value});
      if(response.available){ location.assign('/purchase?trial=1'); return; }
      reminderJoined=true;
    }catch(err){form.querySelector('[role=status]').textContent=err.message;}
    finally{busy=false;button.disabled=false;if(reminderJoined)render();}
    return;
  }
  try {
    const result = await api(authMode === 'register' ? '/api/register' : '/api/login', 'POST', Object.fromEntries(new FormData(form)));
    user = result.user; csrf = result.csrf; form.reset();
    if (user.role === 'admin') throw new Error('Use a customer account to send a request. Your admin dashboard is linked at the top.');
    if (resumeId || wantMore || mode()==='more') { location.reload(); return; }
    stage = 'review';
    history = (await api('/api/purchase/requests')).requests;
  } catch (err) { error = err.message; }
  finally { busy = false; render(); }
});

// ---- start ----
(async () => {
  try {
    cat = await api('/api/purchase/catalogue');
    if(landingQuote)draft.method=cat.plans.some(t=>t.slots===draft.target)?'patreon':'crypto';
    if ((!METHODS.some(m => m[0] === draft.method) && !(draft.method === 'promo' && draft.promo?.free)) || (draft.method === 'trial' && cat.trial_available === false)) draft.method = 'patreon'; // 'slot' is restored below once the session is known
    const trialLink = new URLSearchParams(location.search).get('trial') === '1';
    if (trialLink && cat.trial_available && !draft.promo && draft.servers.length === 1 && total() <= 1 && !draft.spare) {
      draft.method = 'trial';
      draft.target = 0;
    }
    try {
      const session = await api('/api/setup/session');
      user = session.user; csrf = session.csrf;
      if (user && draft.method === 'trial' && (user?.slots?.method || user?.slots?.trial_claimed || !user?.slots?.trial_available)) draft.method = 'patreon';
      history = (await api('/api/purchase/requests')).requests;
      if (mode() === 'more') { await loadUpgrade(); if (upgradeInfo) loadCoins(); if (new URLSearchParams(location.search).get('crypto') === '1') { try { window.history.replaceState(null, '', '/purchase?more=1'); } catch {} setTimeout(watchUpgrade, 300); } }
      if (mode() === 'setup') draft.method = 'slot';
      else if (draft.method === 'slot' || (draft.method === 'trial' && !methods().some(m => m[0] === 'trial'))) draft.method = 'patreon';
      if (draft.promo && user.role === 'customer') { try { draft.promo = await api('/api/promo/check', 'POST', {code: draft.promo.code, count: Math.max(1, count()), method: ['crypto', 'bank'].includes(draft.method) ? draft.method : ''}); } catch (err) { if (draft.method === 'promo') draft.method = 'patreon'; draft.promo = null; error = 'Your promo code was removed: ' + err.message; } }
      if (mode() === 'new' && user.role === 'customer' && count()) { try { validate(); stage = !['trial', 'promo'].includes(draft.method) || user.discord_id ? 'review' : 'account'; } catch { stage = 'build'; } }
    } catch {}
    if (new URLSearchParams(location.search).get('signin') === 'retry') error = 'Discord sign-in could not finish. Please try again.';
    const pat = new URLSearchParams(location.search).get('patreon');
    if (pat) { const say = {linked: 'Patreon connected. Your membership is linked.', connected: 'Patreon connected. Now join the plan on Patreon.', cancelled: 'Patreon connection cancelled.', taken: 'That Patreon account is already linked to another Bumpy account. Ask our team on Discord.', notpaying: 'That Patreon account doesn’t pay for Bumpy, so your current one was kept.', expired: 'The Patreon connection timed out. Please try again.', signin: 'Sign in first, then connect Patreon.', error: 'Patreon couldn’t be connected right now. Please try again in a minute.', unavailable: 'Connecting Patreon isn’t available right now.'}[pat]; if (say) setTimeout(() => toast(say), 900); if (!new URLSearchParams(location.search).get('paid')) { try { window.history.replaceState(null, '', location.pathname + (wantMore ? '?more=1' + (pickedTier ? '&tier=' + pickedTier : '') : '')); } catch {} } }
    if(resumeId && user?.role==='customer'){
      saved=history.find(r=>r.id===resumeId);
      if(!saved){
        root.innerHTML='<section class="form-card"><h1>Checkout unavailable</h1><p>This request may already be complete or belong to a different account. Check Billing before paying again.</p><a class="button primary" href="/billing">View billing</a></section>';
        return;
      }
      window.history.replaceState(null,'','/purchase');
      render(); return;
    }
    const back = new URLSearchParams(location.search).get('paid');
    if (back && user) { saved = {id: back}; try { saved = await latestSaved() || null; } catch { saved = null; } try { window.history.replaceState(null, '', '/purchase'); } catch {} if (saved) { await payCheck(true); try { saved = await latestSaved() || saved; } catch {} } }
    if(trialLink){
      if (draft.method === 'trial') remember();
      else if(!cat.trial_available){setTimeout(()=>document.querySelector('#trial-reminder')?.scrollIntoView({block:'center'}),0);}
    }
    if (inviteToLookup >= 0) { stage = 'build'; remember(); }
    render();
    if (inviteToLookup >= 0 && draft.servers[inviteToLookup]) lookup(inviteToLookup);
  } catch { root.textContent = 'The request form could not load. Please refresh, or contact us on Discord.'; }
})();
let watching = null;
function watchCheck() {
  clearInterval(watching);
  const started = Date.now(); let seen = false;
  const tick = async () => {
    await refreshSaved();
    const checking = (saved?.prepared || []).some(p => p.server?.setup?.stage === 'checking');
    if (checking) seen = true;
    if ((!checking && (seen || Date.now() - started > 15000)) || Date.now() - started > 120000) { clearInterval(watching); watching = null; }
  };
  setTimeout(tick, 800); watching = setInterval(tick, 3000);
}
function celebrateStart(before,after){
  if(!before)return;
  const now=after?.prepared?.find(p=>p.server?.active && p.server.activation==='confirmed' &&
    !['blocked','retry'].includes(p.server.state) &&
    !before.prepared?.some(old=>old.server?.id===p.server.id && old.server.activation==='confirmed'));
  if(now)celebrate('First bump confirmed', (now.server.name||'Your server')+' received its first confirmed Bumpy bump.');
}
// The open list drops a request once it is completed, so look it up among all of the customer's requests then.
async function latestSaved() { const v = await api('/api/purchase/requests'); history = v.requests; return v.requests.find(r => r.id === saved.id) || (await api('/api/purchase/requests?status=all')).requests.find(r => r.id === saved.id); }
async function refreshSaved(strict=false) { if (!saved) return; try { const next = await latestSaved(); if (next) { const before = saved; saved = next; render(); celebrateStart(before, next); } else if(strict)throw Error('Setup unavailable'); } catch(e) {if(strict)throw e;} }
let lastPoll = 0, lastPayCheck = 0;
async function goPay(id) {
  try { const p = await api('/api/purchase/requests/' + encodeURIComponent(id) + '/pay', 'POST', {}); if (p.url) { location.href = p.url; return; } }
  catch (err) { toast(err.message); }
  try { const next = await latestSaved(); if (next) saved = next; } catch {}
}
async function payCheck(force) {
  const c = saved?.crypto; if (!waitingPay(saved) || !c?.id || !['waiting', 'confirming', 'partial'].includes(c.status)) return;
  if (!force && Date.now() - lastPayCheck < 15000) return; lastPayCheck = Date.now();
  try { await api('/api/crypto/' + encodeURIComponent(c.id) + '/check', 'POST', {}); } catch {}
}
async function goUpgrade(slots) {
  try { const p = await api('/api/billing/crypto-upgrade', 'POST', {slots}); if (p.url) { location.href = p.url; return; } }
  catch (err) { toast(err.message); }
}
async function loadUpgrade() { if (!cat?.crypto_auto || user?.role !== 'customer') return; try { upgradeInfo = (await api('/api/billing/crypto-upgrade')).upgrade; upgradeUnavailable=false; } catch { upgradeUnavailable=true; } }
// Back from Heleket after an upgrade: check the payment, then show the new slots.
async function watchUpgrade() {
  for (let i = 0; i < 60; i++) {
    const last = upgradeInfo?.last; if (!last || !['waiting', 'confirming', 'partial'].includes(last.status)) break;
    try { await api('/api/crypto/' + encodeURIComponent(last.id) + '/check', 'POST', {}); } catch {}
    const before = last.status; await loadUpgrade();
    if (upgradeInfo?.last?.status === 'paid' && before !== 'paid') { try { const s = await api('/api/setup/session'); user = s.user; } catch {} render(); celebrate('Upgrade complete!', 'You now have ' + upgradeInfo.last.slots + ' slots. Add servers whenever you like.'); return; }
    render(); await new Promise(r => setTimeout(r, 5000));
  }
}
function celebratePaid(before, after) { if (before?.method === 'patreon' && !before.payment?.verified && after?.payment?.verified) celebrate('Payment received!', (after.setups || []).length ? 'Bumpy is setting up your server now.' : 'Your slots are ready on your dashboard.'); if (waitingPay(before) && after?.paid_at) celebrate('Payment received!', (after.setups || []).length ? 'Bumpy is setting up your server now.' : 'Your slots are ready on your dashboard.'); }
const pageOpened = Date.now();
const moving = r => (r?.method === 'patreon' && !r.payment?.verified && !['closed', 'completed'].includes(r.status) && Date.now() - pageOpened < 30 * 60000) || (waitingPay(r) && ['waiting', 'confirming', 'partial'].includes(r.crypto?.status)) || (r?.setups || [r]).some((_, i) => { const v = (r.prepared || []).find(p => p.slot === i)?.server; return v ? (['joining', 'checking', 'detecting'].includes(v.setup?.stage)) : ['slot', 'trial', 'promo'].includes(r.method) && !['closed', 'completed'].includes(r.status); });
setInterval(async () => {
  if(saved&&!document.hidden)for(const clock of root.querySelectorAll('[data-first-wait]')){
    const value=cooldownTime(Number(clock.dataset.firstWait));
    if(clock.textContent!==value)clock.textContent=value;
  }
  if (!saved || document.hidden || busy || [...root.querySelectorAll('[data-channel-for],[data-ch-input]')].some(i => i.value)) return;
  if (Date.now() - lastPoll < (moving(saved) ? 2500 : 15000)) return; lastPoll = Date.now();
  await payCheck();
  try { const next = await latestSaved(); if (next && JSON.stringify(next) !== JSON.stringify(saved)) { const before = saved; saved = next; render(); celebrateStart(before, next); celebratePaid(before, next); } } catch {}
}, 1000);

// A short celebration: confetti and a card. Skipped for people who prefer less motion.
function celebrate(title, text) {
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { if (typeof toast === 'function') toast(title); return; } } catch {}
  const layer = document.createElement('div'); layer.className = 'confetti'; layer.setAttribute('aria-hidden', 'true');
  const colors = ['#bba2f2', '#8f98ff', '#80d5aa', '#f6c76b', '#f3a1a1', '#ffffff'];
  for (let i = 0; i < 90; i++) { const p = document.createElement('i'); p.style.left = Math.random() * 100 + 'vw'; p.style.background = colors[i % colors.length]; p.style.animationDelay = Math.random() * 0.5 + 's'; p.style.animationDuration = 1.8 + Math.random() * 1.6 + 's'; p.style.setProperty('--x', Math.random() * 240 - 120 + 'px'); p.style.setProperty('--r', Math.random() * 900 - 450 + 'deg'); layer.appendChild(p); }
  const card = document.createElement('div'); card.className = 'celebrate-card'; card.setAttribute('role', 'status');
  card.innerHTML = '<div class="celebrate-emoji">🎉</div><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p>';
  document.body.appendChild(layer); document.body.appendChild(card);
  const done = () => { layer.remove(); card.remove(); }; card.addEventListener('click', done); setTimeout(done, 4600);
}

// ---- Motion: button ripple and number count-up (skipped when the viewer prefers reduced motion) ----
const calmMotion = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();
document.addEventListener('pointerdown', e => {
  if (calmMotion) return;
  const b = e.target.closest('button.primary, a.primary, .button.primary, button.secondary, a.secondary, .button');
  if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, dot = document.createElement('span');
  dot.className = 'ripple'; dot.style.width = dot.style.height = d + 'px'; dot.style.left = (e.clientX - r.left - d / 2) + 'px'; dot.style.top = (e.clientY - r.top - d / 2) + 'px';
  b.appendChild(dot); setTimeout(() => dot.remove(), 650);
}, {passive: true});
function countUp(scope) {
  if (calmMotion || !scope) return;
  scope.querySelectorAll('[data-count]').forEach(el => {
    const m = el.textContent.trim().match(/^([^0-9-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/);
    if (!m) return;
    const target = Number(m[2].replace(/,/g, '')), decimals = (m[2].split('.')[1] || '').length, start = performance.now(), ms = 750;
    if (!Number.isFinite(target) || target === 0) return;
    const fmt = v => m[1] + v.toLocaleString(undefined, {minimumFractionDigits: decimals, maximumFractionDigits: decimals}) + m[3];
    const step = now => { const p = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(target * e); if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(target); };
    el.textContent = fmt(0); requestAnimationFrame(step);
  });
}

// Bar widths are set after each render (the page's security policy blocks inline style attributes).
{ const baseRender = render; render = function () { baseRender(); const pct = v => Math.max(0, Math.min(100, Number(v) || 0)) + '%'; root.querySelectorAll('[data-width]').forEach(el => { if (el.dataset.from != null && el.dataset.from !== el.dataset.width) { el.style.width = pct(el.dataset.from); void el.offsetWidth; } el.style.width = pct(el.dataset.width); }); }; }

// After the customer answers the channel step: refresh, then follow the checks.
window.onChannelStep = async kind => { await refreshSaved(); if (kind !== 'reject') watchCheck(); };
window.onJoinStep = () => refreshSaved(true);

// Accounts made with a username and password have no Discord yet: connect it here (linked to this account).
function discordCard() {
  if (!user || user.role !== 'customer' || user.discord_id) return '';
  return '<section class="connect-card"><div class="connect-icon" aria-hidden="true">' + discordIcon + '</div><div class="connect-copy"><strong>Connect your Discord</strong><p>So Bumpy can message you when your server needs something, and our team can find you. It links to this account; nothing else changes.</p>'
    + (cat.discord.configured ? '<a class="button discord" href="/api/auth/discord/start?link=1&return_to=%2Fpurchase">' + discordIcon + ' Connect Discord</a>' : '')
    + '<label class="connect-alt">' + (cat.discord.configured ? 'Or type your Discord username' : 'Your Discord username') + '<input name="discord_contact" maxlength="100" placeholder="e.g. moonlight.mod" value="' + esc(draft.discord_contact || '') + '"></label></div></section>';
}
if (new URLSearchParams(location.search).get('discord') === 'connected') { setTimeout(() => { try { toast('Discord connected. You can add your server now.'); } catch {} }, 900); window.history.replaceState(null, '', location.pathname); }

// ---- promo codes ----
let promoError = '';
// A code applies to this order: free codes always; discounts only with crypto or bank.
function promoApplies() { const p = draft.promo; return Boolean(p && (p.free ? draft.method === 'promo' : ['crypto', 'bank'].includes(draft.method))); }
function promoFree() { return Boolean(draft.promo?.free && draft.method === 'promo'); }
function promoPrice() { return priceTable()[Math.max(1, count() || 1) - 1]; }
function promoDiscount() { const p = draft.promo, full = promoPrice(); if (!p) return 0; return p.kind === 'days' ? full : p.kind === 'percent' ? Math.round(full * p.value / 100) : Math.min(p.value, full); }
function promoTotal() { return promoFree() ? 0 : Math.max(0, promoPrice() - promoDiscount()); }
function promoBox() {
  if (draft.method === 'trial' || draft.method === 'slot') return '';
  const p = draft.promo;
  if (p) return '<div class="promo-applied' + (promoApplies() ? '' : ' off') + '"><span class="promo-tag">🎟️ <b>' + esc(p.code) + '</b><small>' + esc(p.label) + (promoApplies() ? '' : ' · works with crypto or bank transfer') + '</small></span><button type="button" class="link" data-action="promo-remove">Remove</button></div>'
    + (promoApplies() && total() > p.max_bumpers ? '<p class="promo-error" role="alert">This code covers up to ' + p.max_bumpers + ' bot' + (p.max_bumpers === 1 ? '' : 's') + '. You picked ' + total() + '.</p>' : '');
  if (!draft.promoOpen) return '<button type="button" class="promo-open link" data-action="promo-open">Have a promo code?</button>';
  return '<div class="promo-box"><input id="promo-code" maxlength="40" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="Enter your code" aria-label="Promo code" value="' + esc(draft.promoInput || '') + '"><button type="button" data-action="promo-apply">Apply</button></div>'
    + (promoError ? '<p class="promo-error" role="alert">' + esc(promoError) + '</p>' : '');
}
function celebratePromo() { setTimeout(() => { const el = root.querySelector('.promo-applied'); if (el) el.classList.add('pop'); const sum = root.querySelector('.summary .total'); if (sum) sum.classList.add('pop'); }, 0); }
