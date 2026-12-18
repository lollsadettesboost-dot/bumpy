'use strict';
(()=>{if(navigator.doNotTrack==='1'||navigator.globalPrivacyControl)return;let visitor;try{visitor=sessionStorage.getItem('bumpy-visit');if(!visitor){visitor=crypto.randomUUID();sessionStorage.setItem('bumpy-visit',visitor);}}catch{return;}const emit=(kind,extra={})=>{const body=JSON.stringify({id:crypto.randomUUID(),visitor,kind,page:location.pathname,referrer:document.referrer.split('/').slice(0,3).join('/'),...extra});fetch('/api/website-events',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});};emit('view');
if(location.pathname==='/purchase'){
 const seen=new Set();
 window.trackCheckout=kind=>{
  if(seen.has(kind))return;
  seen.add(kind);
  try{emit(kind);}catch{} // Measurement must never block checkout.
 };
}
document.addEventListener('click',e=>{if(location.pathname==='/purchase')return;const a=e.target.closest('a[href]');if(!a)return;let u;try{u=new URL(a.href);}catch{return;}if(['discord.gg','discord.com'].includes(u.hostname))emit('discord_click',{label:((a.closest('section')?.id||'navigation')+' · '+(a.textContent.trim()||a.getAttribute('aria-label')||'Discord')).slice(0,100),destination:u.origin+u.pathname});});})();
