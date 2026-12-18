'use strict';
const menu = document.querySelector('.nav-toggle');
const links = document.getElementById('site-links');
menu?.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  links?.classList.toggle('open', open);
});
links?.addEventListener('click', event => {
  if (event.target.closest('a')) {
    links.classList.remove('open');
    menu?.setAttribute('aria-expanded', 'false');
  }
});
document.getElementById('preview')?.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget, out = document.getElementById('prevOut');
  const button = form.querySelector('button');
  button.disabled = true;
  out.textContent = 'Looking up your server…';
  try {
    const response = await fetch('/api/preview', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({invite: form.elements.invite.value.trim()})
    });
    const data = await response.json();
    if (response.status === 401) {
      out.textContent = 'Sign in to preview your server. ';
      const link = document.createElement('a'); link.href = '/login'; link.textContent = 'Sign in'; out.append(link);
    } else if (!response.ok) {
      out.textContent = typeof data.detail === 'string' ? data.detail : 'Could not preview this invite.';
    } else {
      out.textContent = `Found ${data.guild_name} · ${data.members} members`;
    }
  } catch {
    out.textContent = 'Could not reach the server. Try again.';
  } finally { button.disabled = false; }
});
const quote = document.getElementById('slot-quote');
if (quote) {
  const prices = JSON.parse(quote.dataset.prices);
  const input = document.getElementById('slot-count');
  const output = document.getElementById('slot-price');
  const link = document.getElementById('slot-link');
  function updateQuote() {
    const count = input.valueAsNumber;
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      output.textContent = 'Enter a whole number from 1 to 100.';
      link.removeAttribute('href');
      return;
    }
    const cents = prices[String(count)] || 221 * count;
    output.textContent = `$${(cents / 100).toFixed(2)} / month`;
    link.href = `/purchase?plan=${count}`;
    link.textContent = `Choose ${count} ${count === 1 ? 'slot' : 'slots'}`;
  }
  input.addEventListener('input', updateQuote);
  updateQuote();
}
