const form = document.getElementById('plan'); let chosen = Number(form.elements.slots.value) || 1;
const q = () => document.getElementById('quote').textContent = chosen + ' slot(s) · one bot on one server per slot';
q();
document.querySelectorAll('.pick').forEach(b => b.onclick = () => { chosen = +b.dataset.n; form.slots.value = chosen; q(); });
form.slots.oninput = () => { chosen = +form.slots.value || 1; q(); };
document.querySelectorAll('[data-pay]').forEach(b => b.onclick = async () => {
  const out = document.getElementById('out'), pay = b.dataset.pay;
  if (pay === 'stripe') {
    const r = await fetch('/api/billing/checkout', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slots:chosen,kind:'monthly'})});
    const d = await r.json(); return r.ok ? location.href = d.url : out.textContent = d.detail;
  }
  const r = await fetch('/api/billing/crypto', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slots:chosen,asset:pay})});
  const d = await r.json();
  out.textContent = r.ok ? 'Send ' + (d.amount_cents/100).toFixed(2) + ' USD in ' + d.asset.toUpperCase() + ' to ' + d.address + ' · ref ' + d.reference : d.detail;
});
document.getElementById('trial').onclick = async () => {
  const r = await fetch('/api/billing/trial', {method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  document.getElementById('out').textContent = r.ok ? 'Trial requested.' : (await r.json()).detail;
};
