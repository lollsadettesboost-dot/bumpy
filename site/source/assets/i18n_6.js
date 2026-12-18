'use strict';
// Shows the website in the visitor's language. Words come from /lang/<code>.js (loaded just before this file);
// any text the page draws later is translated as it appears. Text without a translation stays in English.
(()=>{
const L=window.BUMPY_LANG||{code:'en',dict:{},langs:null};
const LANGS=L.langs||[{code:'en',name:'English'},{code:'es',name:'Español'},{code:'pt-br',name:'Português (Brasil)'},{code:'fr',name:'Français'},{code:'de',name:'Deutsch'},{code:'tr',name:'Türkçe'},{code:'ru',name:'Русский'},{code:'pl',name:'Polski'},{code:'ja',name:'日本語'},{code:'ko',name:'한국어'}];
const D=L.dict||{},code=L.code||'en';
const PUBLIC=['/','/features','/faq','/guides/disboard-auto-bump','/guides/disboard-bump-cooldown','/guides/discord-bump-bots'];
const ENT={amp:'&',lt:'<',gt:'>',quot:'"',nbsp:' '};
const norm=s=>s.replace(/\s+/g,' ').trim();

// Texts with a blank ({}) such as "{} servers" become patterns; the blank keeps whatever the page filled in.
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const exact=new Map(),pats=[];
for(const k in D){if(k.includes('{}')){const parts=k.split('{}');if(parts.join('').trim().length<2)continue;pats.push({re:new RegExp('^'+parts.map(reEsc).join('([\\s\\S]+?)')+'$'),out:D[k],size:parts.join('').length,open:!parts[0]&&!parts[parts.length-1]});}else exact.set(k.replace(/&(amp|lt|gt|quot|nbsp);/g,(m,e)=>ENT[e]),D[k]);}
pats.sort((a,b)=>b.size-a.size);
const memo=new Map();
// A blank holds a value (a number, a date, a name), never a whole sentence. And a pattern with blanks at both ends
// ("{} of {}") only takes numbers, so it can't eat a sentence that merely contains " of ".
const fits=(p,vals)=>!vals.some(x=>/[.!?]\s+\p{Lu}/u.test(x))&&(!p.open||!vals.some(x=>/\p{L}/u.test(x)));
function look(s,depth=0){
  let v=exact.get(s)??null;
  // What fills a blank is translated too ("in 3 days", "Updated 9:27 PM"): whole known texts and joined pieces,
  // but never stitched, so names stay names.
  if(v==null&&/\p{L}/u.test(s)){for(const p of pats){const m=p.re.exec(s);if(!m||!fits(p,m.slice(1)))continue;const vals=m.slice(1).map(x=>(depth<4?find(norm(x),Math.max(2,depth+1)):exact.get(norm(x)))??x);let i=0;v=p.out.replace(/\{(\d?)\}/g,(_,n)=>vals[n?Number(n)-1:i++]??'');break;}}
  return v;}
// When the page joins several texts into one ("+ Add another server", "Get started · Bumpy",
// "One sentence. Another sentence."), translate the pieces one by one.
function pieces(s,depth){
  // Whole sentences first, so a paragraph's last sentence keeps its full stop and still matches.
  const split=joined(s,depth);if(split!=null)return split;
  const a=/^([^\p{L}\p{N}]+)(.*?)$/u.exec(s);
  if(a&&a[2]){const v=find(a[2],depth);if(v!=null)return a[1]+v;}
  const z=/^(.*?\p{L}.*?)([:.!?…]+)$/u.exec(s);
  if(z){const v=find(z[1],depth);if(v!=null)return v+z[2];}
  return null;}
function joined(s,depth){
  for(const re of [/(?<=[.!?])\s+(?=\S)/u,/\s+·\s+/u,/\s+[—–]\s+/u]){
    const sep=s.match(new RegExp(re.source,'gu'));if(!sep)continue;
    const parts=s.split(re),join=(i,j)=>parts.slice(i,j).reduce((acc,p,k)=>acc+(k?sep[i+k-1]:'')+p,'');
    // Longest run of pieces first: "Already paid? Message us…" may be one known text, not two.
    let hit=false,out='';
    for(let i=0;i<parts.length;){let v=null,j=parts.length;
      for(;j>i;j--){v=j-i>1?look(join(i,j),depth):find(parts[i],depth);if(v!=null)break;}
      if(v!=null){hit=true;out+=(i?sep[i-1]:'')+v;i=j;}else{out+=(i?sep[i-1]:'')+parts[i];i++;}}
    if(hit)return out;}
  return null;}
// Last resort for text glued around a number or name ("Up to 10 people", "allowance is 11 extra groups"):
// swap in every longer known phrase found inside it, if that leaves little English behind.
let long=null;const letters=s=>(s.match(/\p{L}/gu)||[]).length;
function stitch(s){
  long??=[...exact.keys()].filter(k=>k.length>=8&&/\s/.test(k)&&!/[<>]/.test(k)).sort((a,b)=>b.length-a.length);
  let out=s;const got=[];
  for(const k of long){if(out.length<k.length)continue;let at=out.indexOf(k);
    while(at>=0){const before=out[at-1]||' ',after=out[at+k.length]||' ';
      if(!/\p{L}/u.test(before)&&!/\p{L}/u.test(after)){out=out.slice(0,at)+'\u0001'+got.length+'\u0002'+out.slice(at+k.length);got.push(exact.get(k));at=out.indexOf(k);}
      else at=out.indexOf(k,at+1);}}
  if(!got.length||letters(out.replace(/\u0001\d+\u0002/g,''))>letters(s)*0.3)return null;
  return out.replace(/\u0001(\d+)\u0002/g,(_,i)=>got[i]);}
function find(s,depth=0){const v=look(s,depth);if(v!=null||depth>3||!/\p{L}/u.test(s))return v;return pieces(s,depth+1)??(depth<2?stitch(s):null);}
function t(raw){
  const s=norm(String(raw??''));if(!s||code==='en')return null;
  if(memo.has(s))return memo.get(s);
  const v=find(s);
  if(memo.size>5000)memo.clear();memo.set(s,v);return v;}
const keep=(raw,v)=>/^\s*/.exec(raw)[0]+v+/\s*$/.exec(raw)[0];
window.bumpyT=s=>t(s)??s;
window.bumpyLang=code;
// Dates and times follow the chosen language ("25 de noviembre de 2026"), not the browser's. Only calls that leave
// the language to the browser change; code that asks for a specific one keeps it.
if(code!=='en'){const loc=code==='pt-br'?'pt-BR':code;
  for(const f of ['toLocaleDateString','toLocaleTimeString','toLocaleString']){const orig=Date.prototype[f];
    Date.prototype[f]=function(l,o){return orig.call(this,l===undefined?loc:l,o);};}}

// Walk the page and translate text and readable attributes.
const SKIP=new Set(['SCRIPT','STYLE','TEXTAREA','CODE','PRE','NOSCRIPT']);
const ATTRS=['placeholder','title','aria-label','alt','data-tip'];
const done=new WeakMap();
function textNode(n){const p=n.parentNode;if(!p||SKIP.has(p.nodeName)||p.closest?.('[translate="no"],.notranslate'))return;if(done.get(n)===n.data)return;const v=t(n.data);if(v!=null){const out=keep(n.data,v);if(out!==n.data){n.data=out;}}done.set(n,n.data);}
function element(el){if(el.closest('[translate="no"],.notranslate'))return;
  for(const a of ATTRS){const old=el.getAttribute(a);if(old){const v=t(old);if(v!=null&&v!==old)el.setAttribute(a,v);}}
  if(el.nodeName==='INPUT'&&/^(submit|button)$/i.test(el.type)&&el.value){const v=t(el.value);if(v!=null)el.value=v;}}
function walk(root){
  if(root.nodeType===3){textNode(root);return;}
  if(root.nodeType!==1&&root.nodeType!==9&&root.nodeType!==11)return;
  if(root.nodeType===1){if(SKIP.has(root.nodeName))return;element(root);}
  const w=document.createTreeWalker(root,5,{acceptNode:n=>n.nodeType===1&&SKIP.has(n.nodeName)?2:1});let n;
  while((n=w.nextNode()))n.nodeType===3?textNode(n):element(n);}
if(code!=='en'){
  document.querySelectorAll('.legal-lang-note').forEach(n=>{n.hidden=false;});
  walk(document);
  new MutationObserver(list=>{for(const m of list){if(m.type==='characterData')textNode(m.target);else if(m.type==='attributes'){if(m.target.nodeType===1)element(m.target);}else for(const n of m.addedNodes)walk(n);}})
    .observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
  for(const f of ['alert','confirm','prompt']){const orig=window[f];if(typeof orig==='function')window[f]=function(msg,...rest){return orig.call(window,msg==null?msg:String(msg).split('\n').map(l=>t(l)??l).join('\n'),...rest);};}
}

// Language menu: any element with data-lang-menu opens it.
const here=()=>{const m=/^\/([a-z]{2}(?:-[a-z]{2})?)(\/.*)?$/.exec(location.pathname);const isLang=m&&LANGS.some(l=>l.code===m[1]);return isLang?(m[2]&&m[2]!=='/'?m[2]:'/'):location.pathname;};
function choose(next){
  try{document.cookie='bumpy_lang='+next+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}
  const p=here();
  if(PUBLIC.includes(p))location.href=(next==='en'?p:'/'+next+(p==='/'?'':p))+location.search+location.hash;
  else location.reload();}
let pop=null;
function close(){if(pop){pop.remove();pop=null;document.querySelectorAll('[data-lang-menu][aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false'));}}
function open(btn){
  close();pop=document.createElement('div');pop.className='lang-pop';pop.setAttribute('role','menu');pop.setAttribute('translate','no');
  for(const l of LANGS){const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',String(l.code===code));b.lang=l.code;b.textContent=l.name;b.addEventListener('click',()=>{close();if(l.code!==code)choose(l.code);});pop.append(b);}
  document.body.append(pop);btn.setAttribute('aria-expanded','true');
  const r=btn.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
  let left=Math.min(Math.max(8,r.right-w),innerWidth-w-8),top=r.bottom+8;if(top+h>innerHeight-8&&r.top-h-8>8)top=r.top-h-8;
  pop.style.left=left+'px';pop.style.top=Math.max(8,top)+'px';
  (pop.querySelector('[aria-checked="true"]')||pop.firstChild).focus();}
document.addEventListener('click',e=>{const btn=e.target.closest?.('[data-lang-menu]');if(btn){e.preventDefault();e.stopPropagation();pop&&btn.getAttribute('aria-expanded')==='true'?close():open(btn);return;}if(pop&&!pop.contains(e.target))close();},true);
document.addEventListener('keydown',e=>{if(!pop)return;if(e.key==='Escape'){const b=document.querySelector('[data-lang-menu][aria-expanded="true"]');close();b?.focus();}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const items=[...pop.querySelectorAll('button')],i=items.indexOf(document.activeElement);items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();}});
addEventListener('resize',close);addEventListener('scroll',close,{passive:true});
// Buttons show the current language's short code.
const label=()=>document.querySelectorAll('[data-lang-code]').forEach(s=>{const c=code==='pt-br'?'PT':code.toUpperCase();if(s.textContent!==c)s.textContent=c;});
label();new MutationObserver(label).observe(document.documentElement,{subtree:true,childList:true});
})();
