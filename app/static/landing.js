const feed = document.getElementById('feed');
const beats = [
  ['Account 1', 'used /bump', 'DISBOARD · APP · 4:00 PM', true],
  ['DISBOARD', 'is responding…', 'DISBOARD · APP · 4:00 PM', false],
  ['DISBOARD', 'Bump done! 👍', 'DISBOARD · APP · 4:00 PM', true],
  ['DISBOARD', 'Check it out on DISBOARD.', 'DISBOARD · APP · 4:00 PM', true],
];
let i = 0;
function beat() {
  feed.replaceChildren();
  const [who, text, meta, ok] = beats[i % beats.length];
  const row = document.createElement('div');
  row.className = 'msg';
  row.innerHTML = '<img src="/static/brands/disboard.png" alt=""><div><div class="who">' + meta + '</div><div class="body"><b>' + who + '</b> ' + text + '</div></div>';
  feed.appendChild(row);
  i++;
}
beat(); setInterval(beat, 2000);
const clock = document.getElementById('clock');
const tick = () => clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
tick(); setInterval(tick, 20000);
setInterval(async () => {
  try { const d = await (await fetch('/api/live')).json();
    document.getElementById('live').textContent = d.bumps.toLocaleString(); } catch {}
}, 15000);
const n = document.getElementById('n');
const price = (s) => s <= 1 ? 488 : s === 3 ? 799 : s === 6 ? 1449 : s === 12 ? 2649 : Math.round(221 * s);
function quote() {
  const s = Math.max(7, Math.min(100, +n.value || 12));
  const cents = price(s);
  document.getElementById('tot').textContent = '$' + (cents / 100).toFixed(2) + ' / month';
  document.getElementById('per').textContent = '$' + (cents / 100 / s).toFixed(2) + ' per slot · Card or PayPal';
  document.getElementById('go').textContent = 'Choose ' + s + ' slots';
  document.getElementById('go').href = '/purchase?plan=' + s;
}
n.oninput = quote; quote();
document.getElementById('preview').onsubmit = async (e) => {
  e.preventDefault();
  const out = document.getElementById('prevOut');
  try {
    const r = await fetch('/api/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ invite: e.target.invite.value }) });
    const d = await r.json();
    out.textContent = r.ok ? 'Found ' + d.guild_name + ' · ' + d.members + ' members' : d.detail;
  } catch { out.textContent = 'Errore di rete'; }
};
