'use strict';
const $=selector=>document.querySelector(selector);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduced.matches,cycle=0,spacing=true,count=4,plan='standard',ticks=0;
const visible=new Set();
const observer=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){e.target.classList.add('is-visible');visible.add(e.target);}else visible.delete(e.target);}},{threshold:.15});
document.querySelectorAll('.reveal,.hero-visual,.spacing-demo,.pro-demo,.delay-demo,.recovery-flow,.dashboard-preview,.cycle-diagram,.custom-command-demo').forEach(el=>observer.observe(el));
if(!reduced.matches)document.body.classList.add('js-motion');
function inView(selector){const el=$(selector);return el&&visible.has(el);}
// The homepage and /features share this script, so every demo checks that its elements exist.
const motionToggle=$('#motion-toggle');
function motion(){document.body.classList.toggle('motion-paused',paused);if(!motionToggle)return;motionToggle.setAttribute('aria-pressed',String(paused));motionToggle.textContent=paused?'Play animations':'Pause animations';}
motionToggle?.addEventListener('click',()=>{paused=!paused;motion();});reduced.addEventListener('change',()=>{paused=reduced.matches;motion();});motion();
// Demo clock for the bump channel: the first message is 12:00 PM, then one bump about every two hours.
let stamp=12*60;
function clock(m){const h=Math.floor(m/60)%24;return ((h+11)%12+1)+':'+String(m%60).padStart(2,'0')+' '+(h<12?'AM':'PM');}
function advanceCycle(){
 const number=cycle+1,feed=$('#bump-feed');
 if(feed){
  stamp+=121;if(stamp>=23*60)stamp=9*60;
  const message=document.createElement('div');message.className='dc-msg new-message';
  message.innerHTML='<img class="dc-av" src="/brands/disboard.png" width="40" height="40" alt=""><div class="dc-body"><div class="dc-reply"><span class="dc-mini avatar-'+['one','two','three'][cycle]+'">'+number+'</span><b>Account '+number+'</b> used <span class="dc-cmd">/bump</span></div><div class="dc-head"><b class="dc-bot">DISBOARD</b><span class="dc-app">APP</span><time>Today at '+clock(stamp)+'</time></div><div class="dc-embed"><p><b>Bump done!</b> 👍</p><p>Check it out on DISBOARD.</p></div></div>';
  feed.append(message);while(feed.children.length>2)feed.firstElementChild.remove();
 }
 cycle=(cycle+1)%3;document.querySelectorAll('[data-cycle-avatar]').forEach(el=>el.classList.toggle('selected',Number(el.dataset.cycleAvatar)===cycle));
 const cards=document.querySelectorAll('.preview-server');cards.forEach((card,i)=>{const badge=card.lastElementChild;badge.className=i===cycle?'green-tag':'purple-tag';badge.textContent=i===cycle?'Confirmed':i===(cycle+1)%3?'Up next':'Scheduled';});
}
cycle=1;advanceCycle();
function time(minutes){const seconds=Math.round(minutes*60);const h=12+Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;return h+':'+String(m).padStart(2,'0')+(s?':'+String(s).padStart(2,'0'):'');}
function spacingDemo(rebuild=false){
 const duration=plan==='pro'?30:120,gap=duration/count;
 if(rebuild||$('#spacing-lanes').children.length!==count){$('#spacing-lanes').replaceChildren();for(let i=0;i<count;i++){const lane=document.createElement('div');lane.className='spacing-lane';lane.innerHTML='<span class="lane-name">Server '+(i+1)+'</span><div class="lane-track"><span class="lane-marker"><b>'+['☾','✦','❋','◈','✧','☀','◇','✿'][i]+'</b><time>12:00</time></span></div>';$('#spacing-lanes').append(lane);}}
 document.querySelectorAll('.lane-marker').forEach((marker,i)=>{marker.style.left=spacing?(i/count*78)+'%':'0%';marker.querySelector('time').textContent=time(spacing?i*gap:0);});
 $('#spacing-toggle').setAttribute('aria-checked',String(spacing));$('#window-end').textContent=duration===120?'2-hour window':'30-minute window';
 $('#spacing-result').textContent=spacing?count+' servers. A new moment every '+(Number.isInteger(gap)?gap:gap.toFixed(2))+' minutes.':'Spacing off: every server aims for the same moment.';
 document.querySelectorAll('[data-server-count]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.serverCount)===count)));document.querySelectorAll('[data-demo-plan]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.demoPlan===plan)));
}
if($('#spacing-lanes')){$('#spacing-toggle').addEventListener('click',()=>{spacing=!spacing;spacingDemo();});document.querySelectorAll('[data-server-count]').forEach(el=>el.addEventListener('click',()=>{count=Number(el.dataset.serverCount);spacingDemo(true);}));document.querySelectorAll('[data-demo-plan]').forEach(el=>el.addEventListener('click',()=>{plan=el.dataset.demoPlan;spacingDemo();}));spacingDemo(true);}
const pro=$('.pro-demo');if(pro){pro.insertAdjacentHTML('afterend','<p class="auto-demo-note" id="pro-demo-note">Demo: the cooldown allows an earlier attempt.</p>');pro.children[0].classList.add('active');}
let proFast=true,recovery=0,spacingPhase=0;const delays=[124,248,87,193,278];
const timer=setInterval(()=>{
 if(paused||document.hidden)return;ticks++;
 if(ticks%5===0&&(inView('.cycle-diagram')||inView('.dashboard-preview')))advanceCycle();
 if(ticks%4===0&&inView('.spacing-demo')){spacingPhase++;if(spacingPhase%4===1)spacing=false;else if(spacingPhase%4===2)spacing=true;else if(spacingPhase%4===3){count=count===4?8:4;spacing=true;}else spacing=true;spacingDemo();}
 if(ticks%5===0&&inView('.delay-demo')){const delay=delays[Math.floor(ticks/5)%delays.length];$('.delay-track span').style.left=((delay-62)/238*95)+'%';$('.delay-demo b').textContent=delay+' sec · demo';}
 if(ticks%6===0&&inView('.pro-demo')){proFast=!proFast;pro.children[0].classList.toggle('active',proFast);pro.children[2].classList.toggle('active',!proFast);$('#pro-demo-note').textContent=proFast?'Demo: the wait clears → timing is reassessed.':'Demo: a longer cooldown → wait, then retry.';}
 if(ticks%5===0&&inView('.custom-command-demo')){const alternate=Math.floor(ticks/5)%2;$('#custom-demo-bot').textContent=alternate?'OneBump':'Discadia';$('#custom-demo-state').textContent=alternate?'Command sent · demo':'Command scheduled · demo';}
 if(ticks%3===0&&inView('.recovery-flow')){const steps=document.querySelectorAll('.recovery-flow>span');steps.forEach((el,i)=>el.classList.toggle('active',i===recovery));recovery=(recovery+1)%steps.length;}
},1000);
window.addEventListener('pagehide',()=>{clearInterval(timer);observer.disconnect();});

// Only render plain text from the public review feed; never execute Discord content.
(()=>{
 const track=$('#reviews-track');if(!track)return;
 const reverse=$('#reviews-reverse'),panel=track.parentElement;
 const rows=[track,reverse].filter(Boolean).map((el,i)=>({el,dir:i?-1:1,pos:0,width:0}));
 const pauseButton=$('#reviews-pause'),controls=$('.reviews-controls');
 let reviewPaused=reduced.matches,signature='',loading=false,interactionUntil=0,lastFrame=0,frame=0,visible=false;
 let cards=[],split=false;
 function pauseLabel(){pauseButton.textContent=reviewPaused?'Play reviews':'Pause reviews';pauseButton.setAttribute('aria-pressed',String(reviewPaused));}
 function canMove(){return visible&&!document.hidden&&!reviewPaused&&!paused&&!panel.matches(':focus-within')&&
   !(matchMedia('(hover:hover)').matches&&panel.matches(':hover'))&&Date.now()>interactionUntil;}
 function measure(){
  for(const row of rows){
   const el=row.el,card=el.firstElementChild;
   row.width=card&&!el.hidden&&el.scrollWidth>el.clientWidth?card.getBoundingClientRect().width+parseFloat(getComputedStyle(el).gap):0;
  }
  controls.hidden=!rows.some(row=>row.width);
  lastFrame=0;
 }
 function arrange(force=false){
  const columns=panel.clientWidth>990?3:panel.clientWidth>650?2:1;
  const next=Boolean(reverse)&&cards.length>=2*(columns+1);
  if(force||split!==next){
   split=next;
   if(reverse){reverse.hidden=!split;reverse.replaceChildren();}
   track.replaceChildren();
   if(!cards.length){
    const empty=document.createElement('p');empty.className='reviews-empty';empty.textContent='Reviews are available on Discord.';track.append(empty);
   }
   cards.forEach((card,i)=>(split&&i%2?reverse:track).append(card));
   for(const {el} of rows)el.scrollLeft=0;
  }
  measure();
 }
 new ResizeObserver(()=>arrange()).observe(panel);
 function hold(){interactionUntil=Date.now()+6000;lastFrame=0;}
 for(const event of ['touchstart','touchmove','wheel','pointerdown'])panel.addEventListener(event,hold,{passive:true});
 pauseLabel();
 pauseButton.addEventListener('click',()=>{reviewPaused=!reviewPaused;interactionUntil=0;pauseLabel();});
 reduced.addEventListener('change',()=>{reviewPaused=reduced.matches;pauseLabel();});
 function step(direction){
  hold();
  for(const {el,width,dir} of rows){
   if(!width)continue;
   let pos=el.scrollLeft*dir;
   if(direction<0&&pos<width){el.prepend(el.lastElementChild);pos+=width;}
   if(direction>0&&pos+width>el.scrollWidth-el.clientWidth&&pos>=width-.5){el.append(el.firstElementChild);pos-=width;}
   el.scrollLeft=dir*pos;
   el.scrollTo({left:dir*(pos+width*direction),behavior:reduced.matches?'instant':'smooth'});
  }
 }
 $('#reviews-prev').addEventListener('click',()=>step(-1));
 $('#reviews-next').addEventListener('click',()=>step(1));
 async function refresh(){if(loading||document.hidden)return;loading=true;try{const r=await fetch('/api/reviews');if(!r.ok)throw new Error('Review feed unavailable');const data=await r.json();const fresh=data.updated_at>0&&Date.now()-data.updated_at<180000;$('#reviews-live-badge').hidden=!fresh;$('#reviews-status').textContent=fresh?'Synced from Discord':data.reviews.length?'Latest saved Discord reviews':'Read reviews on Discord';const next=JSON.stringify(data.reviews);if(next===signature)return;const fragment=document.createDocumentFragment();
 for(const review of data.reviews){
  const card=document.createElement('article');
  card.className='review-card';
  const channel=document.createElement('a');
  channel.className='review-channel';
  channel.href='https://discord.gg/TsR9YDjG3w';
  channel.target='_blank';
  channel.rel='noopener noreferrer';
  channel.setAttribute('aria-label','Open the reviews channel on Discord');
  const hash=document.createElement('b'),title=document.createElement('span'),source=document.createElement('span');
  hash.textContent='#';title.textContent='⭐・reviews';source.textContent='Discord ↗';
  channel.append(hash,title,source);
  const avatar=document.createElement('img');
  avatar.src=/^https:\/\/cdn\.discordapp\.com\//.test(review.avatar)?review.avatar:'/ghost.png';
  avatar.addEventListener('error',()=>{avatar.src='/ghost.png';},{once:true});
  avatar.alt='';avatar.width=40;avatar.height=40;avatar.loading='lazy';
  const author=document.createElement('header'),name=document.createElement('strong'),date=document.createElement('time');
  author.className='review-author';
  name.textContent=review.name;name.title=review.name;
  const posted=new Date(review.created_at);
  if(Number.isFinite(posted.valueOf())){
   date.dateTime=posted.toISOString();
   date.textContent=posted.toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'});
   date.title=posted.toLocaleString();
  }
  author.append(name,date);
  const quote=document.createElement('blockquote');
  quote.textContent=review.content;
  card.append(channel,avatar,author,quote);
  fragment.append(card);
 }
 if(panel.matches(':focus-within')||Date.now()<interactionUntil||(cards.length&&panel.matches(':hover')&&matchMedia('(hover:hover)').matches))return;
 cards=Array.from(fragment.children);signature=next;arrange(true);
 }catch{$('#reviews-live-badge').hidden=true;$('#reviews-status').textContent=cards.length?'Latest saved Discord reviews':'Read reviews on Discord';}finally{loading=false;}}
 refresh();setInterval(refresh,30000);
 function glide(now){
  if(canMove()){
   for(const row of rows){
    const {el,dir,width}=row;
    if(!width)continue;
    if(!lastFrame)row.pos=dir*el.scrollLeft;
    else row.pos+=Math.min(now-lastFrame,50)*.024;
    while(row.pos>=width){el.append(el.firstElementChild);row.pos-=width;}
    el.scrollLeft=dir*row.pos;
   }
   lastFrame=now;
  }else lastFrame=0;
  if(visible)frame=requestAnimationFrame(glide);
 }
 new IntersectionObserver(([entry])=>{
   visible=entry.isIntersecting;lastFrame=0;
   cancelAnimationFrame(frame);
   if(visible)frame=requestAnimationFrame(glide);
 }).observe(panel);
})();

// Live numbers: count up when the strip comes into view, then tick up as new confirmed bumps land.
(()=>{
 const strip=$('#proof');if(!strip)return;
 const counter=strip.querySelector('[data-odo]');
 if(!counter)return;
 let seen=false,shown=null,latest=0,opening=0,settle=0,revision=0;
 const fmt=v=>Math.round(v).toLocaleString('en-US'),plus=v=>fmt(v)+'+';
 function animate(el,from,to,ms){if(reduced.matches||paused||from===to){el.textContent=plus(to);return;}const start=performance.now();const tick=now=>{const p=Math.min((now-start)/ms,1),e=1-Math.pow(1-p,4);el.textContent=p<1?fmt(from+(to-from)*e):plus(to);if(p<1)requestAnimationFrame(tick);else{const item=el.parentElement;item.classList.remove('counted');void item.offsetWidth;item.classList.add('counted');}};requestAnimationFrame(tick);}

 // Hero counter as a rolling odometer: one tile per digit, each tile a strip of 0-9 twice so it can always roll forward.
 // Each digit occupies 5% of its 20-row strip, even after resizing.
 function odo(el,value,{zero=false,dur=1250,stagger=65,instant=false}={}){
  const text=plus(value),chars=[...text],still=instant||reduced.matches||paused;
  if(el.dataset.len!==String(chars.length)){
   el.replaceChildren();el.classList.add('odo');
   const sr=document.createElement('span');sr.className='sr-only';el.append(sr);
   for(const ch of chars){const t=document.createElement('span');t.setAttribute('aria-hidden','true');
    if(/\d/.test(ch)){t.className='odo-d';const strip=document.createElement('span');strip.className='odo-s';for(let k=0;k<20;k++){const n=document.createElement('span');n.textContent=k%10;strip.append(n);}t.append(strip);t.dataset.i='0';}
    else{t.className='odo-p';t.textContent=ch;}
    el.append(t);}
   el.dataset.len=String(chars.length);
  }
  el.querySelector('.sr-only').textContent=plus(latest);
  const tiles=[...el.querySelectorAll('.odo-d')],digits=chars.filter(c=>/\d/.test(c)).map(Number);
  tiles.forEach((t,i)=>{
   const strip=t.firstElementChild,cur=Number(t.dataset.i),target=zero?0:10+digits[i];
   const place=(k,anim,delay=0)=>{strip.style.transition=anim?'transform '+dur+'ms cubic-bezier(.65,0,.35,1) '+delay+'ms':'none';strip.style.transform='translateY(-'+(k*5)+'%)';t.dataset.i=String(k);};
   if(zero||still){place(zero?0:target,false);return;}
   if(target===cur)return;
   // Rolling down to a smaller digit would spin backwards: jump to the same digit one lap earlier first.
   if(target<cur){place(cur-10,false);void strip.offsetHeight;}
   place(target,true,(tiles.length-1-i)*stagger);
  });
 }
 // Opening animation ends at the first snapshot. Later events wait their turn.
 const badgeDelta=document.createElement('span');
 badgeDelta.className='proof-plus';badgeDelta.setAttribute('aria-hidden','true');
 function clearDelta(){badgeDelta.remove();strip.classList.remove('bumped');}
 function finish(){
  clearTimeout(opening);clearTimeout(settle);opening=settle=0;clearDelta();
  if(latest){shown=latest;odo(counter,shown,{instant:true});}
 }
 function quiet(){return paused||reduced.matches||document.hidden||!seen;}
 function advance(total){
  if(quiet()){finish();return;}
  const delta=total-shown;
  if(!delta)return;
  if(delta<0){finish();return;}
  const grew=String(total).length>String(shown).length;
  shown=total;
  odo(counter,shown,{dur:550,stagger:45,instant:grew});
  badgeDelta.textContent='+'+fmt(delta);
  strip.append(badgeDelta);strip.classList.add('bumped');
  settle=setTimeout(()=>{
   settle=0;clearDelta();
   if(latest!==shown)advance(latest);
  },1550);
 }
 function start(){
  if(!latest||shown!==null)return;
  if(quiet()){finish();return;}
  const snapshot=latest;
  shown=snapshot-1;
  odo(counter,shown,{zero:true});
  void counter.offsetWidth;
  odo(counter,shown);
  opening=setTimeout(()=>{
   opening=0;advance(snapshot);
  },1250+65*(String(shown).length-1)+500);
 }
 function apply(data){
  const total=Number(data.bumps_total);
  if(!Number.isSafeInteger(total)||total<1)return;
  revision++;
  const initial=!latest;
  latest=total;
  reviewCount(data.reviews,initial);
  if(initial){
   strip.hidden=false;
   odo(counter,total,{zero:!paused&&!reduced.matches,instant:true});
   watch.observe(strip);
   return;
  }
  if(shown===null)return;
  if(quiet()||total<shown){finish();return;}
  if(!opening&&!settle)advance(total);
 }
 async function load(){
  if(document.hidden||(!seen&&!strip.hidden))return;
  const before=revision;
  try{
   const r=await fetch('/api/stats',{cache:'no-store'});
   if(!r.ok)return;
   const data=await r.json();
   if(before===revision)apply(data);
  }catch{}
 }
 // Review count sits in the reviews heading and counts up when that heading comes into view.
 const badge=$('#reviews-count'),badgeNum=badge&&badge.querySelector('[data-review-count]');let reviewsSeen=false,reviewsTotal=0;
 function reviewCount(n,first){if(!badge||!n)return;const was=reviewsTotal;reviewsTotal=Number(n);badge.hidden=false;if(first){badgeNum.textContent=reduced.matches?plus(reviewsTotal):'0';reviewWatch.observe(badge);}else if(reviewsSeen&&reviewsTotal!==was)animate(badgeNum,was,reviewsTotal,900);}
 const reviewWatch=new IntersectionObserver(entries=>{if(!entries.some(e=>e.isIntersecting)||reviewsSeen)return;reviewsSeen=true;animate(badgeNum,0,reviewsTotal,1400);},{threshold:.6});
 const watch=new IntersectionObserver(entries=>{
  seen=entries[entries.length-1].isIntersecting;
  if(seen)start();else if(shown!==null)finish();
 });
 motionToggle?.addEventListener('click',()=>{if(paused)finish();});
 reduced.addEventListener('change',()=>{if(reduced.matches)finish();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();else if(!latest)load();});
 let live=null,lastLive=0,timer;
 function connect(){
  load();
  if('EventSource' in window){
   live=new EventSource('/api/stats/live');
   live.onerror=()=>strip.classList.remove('connected');
   live.onmessage=e=>{
    try{
     const data=JSON.parse(e.data);
     if(!data.bumps_total)return;
     lastLive=Date.now();strip.classList.add('connected');apply(data);
    }catch{}
   };
  }
  timer=setInterval(()=>{if(!live||live.readyState===2||Date.now()-lastLive>90000)load();},60000);
 }
 connect();
 window.addEventListener('pagehide',()=>{finish();clearInterval(timer);live?.close();strip.classList.remove('connected');});
 window.addEventListener('pageshow',e=>{if(e.persisted)connect();});
})();

// Phones: features become tabs (desktop keeps the full grid), and a trial button follows once the hero is out of view.
(()=>{
 const grid=$('.feature-grid'),cards=grid?[...grid.querySelectorAll('.feature-card[data-tab]')]:[];
 if(cards.length){
  const bar=document.createElement('div');bar.className='feature-tabs';bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Features');
  const pick=i=>{cards.forEach((card,j)=>{card.classList.toggle('tab-off',j!==i);if(j===i)card.classList.add('is-visible');});[...bar.children].forEach((b,j)=>{b.setAttribute('aria-selected',String(j===i));b.tabIndex=j===i?0:-1;});const b=bar.children[i];bar.scrollTo({left:b.offsetLeft-bar.clientWidth/2+b.offsetWidth/2,behavior:reduced.matches?'auto':'smooth'});};
  cards.forEach((card,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.textContent=card.dataset.tab;b.addEventListener('click',()=>pick(i));b.addEventListener('keydown',e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;const n=(i+(e.key==='ArrowRight'?1:cards.length-1))%cards.length;pick(n);bar.children[n].focus();});bar.append(b);});
  grid.before(bar);grid.closest('section').classList.add('features-tabbed');pick(0);
 }
 const cta=$('#mobile-cta'),hero=$('.hero');if(!cta||!hero)return;
 const near=new Set();const end=[$('.final-section'),$('.site-footer')].filter(Boolean);
 const io=new IntersectionObserver(entries=>{for(const e of entries)e.isIntersecting?near.add(e.target):near.delete(e.target);cta.classList.toggle('show',!near.size);});
 near.add(hero);[hero,...end].forEach(el=>io.observe(el));cta.hidden=false;document.body.classList.add('has-mobile-cta');
})();

// Homepage invite box: look a server up from its invite, then start the trial (or plans) with it filled in.
(()=>{
 const form=$('#invite-form');if(!form)return;
 const input=$('#invite-input'),status=$('#invite-status'),result=$('#invite-result'),button=form.querySelector('button');
 const hint=status.textContent;let last='',run=0;
 const codeOf=raw=>{const v=String(raw||'').trim();const m=v.match(/^(?:https?:\/\/)?(?:www\.)?(?:discord(?:app)?\.com\/invite|discord\.gg)\/([A-Za-z0-9-]{2,40})\/?(?:[?#].*)?$/i);return m?m[1]:/^[A-Za-z0-9-]{2,40}$/.test(v)?v:'';};
 const say=(text,kind='')=>{status.textContent=text;status.dataset.kind=kind;};
 function show(v){
  const icon=$('#invite-icon');icon.replaceChildren();
  if(/^https:\/\/cdn\.discordapp\.com\//.test(v.icon||'')){const img=document.createElement('img');img.src=v.icon+'?size=96';img.alt='';img.width=48;img.height=48;icon.append(img);}
  else icon.textContent=(String(v.name||'?').trim().charAt(0)||'?').toUpperCase();
  $('#invite-name').textContent=v.name||'Your server';
  $('#invite-members').textContent=v.members?Number(v.members).toLocaleString('en-US')+' members':'Discord server';
  const invite=encodeURIComponent(v.invite||'');
  $('#invite-trial').href='/purchase?trial=1&invite='+invite;$('#invite-plans').href='/purchase?invite='+invite;
  result.hidden=false;
 }
 async function find(){
  const code=codeOf(input.value);
  if(!code){result.hidden=true;last='';say(input.value.trim()?'That doesn’t look like an invite. It looks like discord.gg/your-server.':'Paste your server invite first.','error');return;}
  if(code===last&&!result.hidden)return;
  const mine=++run;last=code;result.hidden=true;button.disabled=true;say('Looking up your server…');
  try{
   const r=await fetch('/api/setup/invite?invite='+encodeURIComponent(code));const v=await r.json().catch(()=>({}));
   if(mine!==run)return;
   if(r.status===429)throw new Error('Too many lookups. Try again in a minute.');
   if(!r.ok)throw new Error(v.error==='Use a server invite.'?'That invite isn’t for a server. Use a server invite.':'We couldn’t find that server. Check the invite hasn’t expired.');
   show(v);say('');
  }catch(e){if(mine!==run)return;last='';say(e instanceof TypeError?'Bumpy couldn’t be reached. Check your connection.':e.message,'error');}
  finally{if(mine===run)button.disabled=false;}
 }
 form.addEventListener('submit',e=>{e.preventDefault();find();});
 input.addEventListener('paste',()=>setTimeout(find,0));
 input.addEventListener('input',()=>{if(!input.value.trim()){result.hidden=true;last='';say(hint);}});
})();

;(() => {
 const box=document.querySelector('#slot-quote');
 if(!box)return;
 const controls=box.querySelector('.quote-controls'), number=controls.querySelector('input'), range=controls.querySelector('[type=range]');
 const amount=box.querySelector('output'), note=box.querySelector('small'), link=box.querySelector('a');
 const usd=c=>'$'+(c/100).toFixed(2);
 fetch('/api/purchase/catalogue').then(r=>r.json()).then(cat=>{
   if(cat.trial_available===false){
     const hero=$('.home-v2 .hero');
     if(hero){hero.classList.add('waitlisted');hero.querySelector('.micro').textContent='Trial spots are full. Get an email when one opens.';hero.querySelector('.text-link').firstChild.nodeValue='Plans from $4.88/mo ';}
     const mobile=$('#mobile-cta');if(mobile){const caption=mobile.querySelector('strong,b');if(caption)caption.textContent='Trials currently full';}
     for(const a of document.querySelectorAll('a[href^="/purchase?trial=1"]')){
       const label=Array.from(a.childNodes).find(n=>n.nodeType===3&&n.textContent.trim());
       if(label)label.textContent=a.closest('.hero-actions')?'Join trial waitlist ':'Trial waitlist ';
     }
     const hint=document.querySelector('.pm-trial p');
     if(hint)hint.textContent='Full right now · Get an email when a spot opens';
   }
   const prices=cat.crypto_prices;
   if(!Array.isArray(prices)||prices.length!==100||!prices.every(c=>Number.isInteger(c)&&c>0))return;
   function show(n){
     if(!Number.isInteger(n)||n<1||n>prices.length){amount.textContent='Choose 1–100';note.textContent='Enter a whole number';link.removeAttribute('href');return;}
     range.value=n;
     if(number.valueAsNumber!==n)number.value=n;
     const cents=prices[n-1];
     for(const btn of controls.querySelectorAll('button'))btn.setAttribute('aria-pressed',Number(btn.textContent)===n);
     range.style.setProperty('--fill',(n-1)*100/99+'%');
     amount.textContent=usd(cents)+' / month';
     note.textContent=usd(Math.round(cents/n))+' per slot · '+(n>cat.prices.length?'Crypto only':cat.plans.some(t=>t.slots===n)?'Card, PayPal or crypto':'Crypto or bank transfer');
     link.href='/purchase?plan='+n+'&quote=1';
     link.firstChild.nodeValue='Choose '+n+' slot'+(n===1?'':'s')+' ';
   }
   for(const el of [number,range])el.addEventListener('input',()=>show(el.valueAsNumber));
   controls.addEventListener('click',e=>{if(e.target.matches('button'))show(Number(e.target.textContent));});
   show(12);controls.hidden=false;
 }).catch(()=>{}); // The normal purchase link works without pricing data.
})();

// Moonlight Café. Geometry stays deterministic while the demo clock changes the light.
function createTourSky(host){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return ()=>{};
 canvas.setAttribute('aria-hidden','true');
 host.prepend(canvas);
 const W=600,H=156,water=115,tau=Math.PI*2;
 let aspect=1,seed=7243;
 function random(){seed=seed*16807%2147483647;return seed/2147483647;}
 function resize(){
  const d=Math.min(2,window.devicePixelRatio||1.5);
  canvas.width=Math.max(1,Math.round(host.clientWidth*d));
  canvas.height=Math.max(1,Math.round(host.clientHeight*d));
  aspect=canvas.height*W/(canvas.width*H);
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
 }
 const clamp=x=>Math.max(0,Math.min(1,x));
 const mix=(a,b,k)=>a.map((v,i)=>Math.round(v+(b[i]-v)*k));
 const rgb=c=>'rgb('+c.join(',')+')';
 function poly(points,color){
  ctx.fillStyle=color;ctx.beginPath();
  for(const [x,y] of points)ctx.lineTo(x,y);
  ctx.closePath();ctx.fill();
 }
 function oval(x,y,r,h,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,r,h,0,0,tau);ctx.fill();
 }
 function glow(x,y,r,color){
  const light=ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,color);light.addColorStop(1,'transparent');
  ctx.fillStyle=light;ctx.fillRect(x-r,y-r,r*2,r*2);
 }
 function fade(y,end,colors){
  const g=ctx.createLinearGradient(0,y,0,end);
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
  return g;
 }
 // Zenith, sky, horizon, distant mountains, shaded faces, forest, shore, snow.
 const keys=[
  [0,'101235 302a68 9678bb 514781 302b61 222040 11132c a7a0e4'],
  [4.5,'14163d 393578 a37db6 5f4982 383069 252049 12142d b6a6ed'],
  [5.7,'473b8d b272b0 ffad8b 995f8c 56407d 352955 1a1937 ffd3ca'],
  [6.6,'7767c2 f5a3ae ffe8af c48496 76588e 433365 231c40 fff4dc'],
  [8,'608acb b2cff1 fff0d4 9995c6 646999 384871 1b2445 fff8ed'],
  [12,'467eca 9cc9fc dff1ff 809bce 505e9b 314a73 172945 f7f8ff'],
  [15.8,'6668ba c1b3ec ffe1c3 a692c2 635792 393563 1d1c3c fff1e1'],
  [17.4,'624baf f5909a ffd588 bf7591 724580 452b5c 251933 ffdabc'],
  [18.25,'433077 c76799 ffaa62 975076 4b326c 31204a 19132c ffbd96'],
  [19.3,'211c54 6953aa e893b6 655090 3a306b 24204e 13122c d6b8ee'],
  [21,'111338 352e73 977ec4 524584 322959 231e45 11122a a49dee'],
  [24,'101235 302a68 9678bb 514781 302b61 222040 11132c a7a0e4']
 ].map(([hour,set])=>[hour,set.split(' ').map(c=>c.match(/../g).map(v=>parseInt(v,16)))]);
 const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 const stars=list(85,()=>[random()*W,random()*90,random()**3*1.05+.35,random()*tau]);
 const ripples=list(170,()=>[random()*W,random()*40,random()*11+2,random()*tau]);
 const clouds=list(11,()=>[random()*W,7+random()*58,25+random()*68,random()*2+1]);
 const peaks=[[0,69],[55,38],[105,74],[161,47],[195,66],[256,25],[310,73],[348,54],[410,94],[462,76],[532,33],[600,73]];
 function rough(line,amount){
  const out=[];
  for(let i=1;i<line.length;i++){
   const [x,y]=line[i-1],[u,v]=line[i];
   for(let j=x;j<u;j+=2)out.push([j,y+(v-y)*(j-x)/(u-x)+(j===x?0:(random()-.5)*amount)]);
  }
  return out.concat([line.at(-1)]);
 }
 const range=rough(peaks,4),far=rough([[0,53],[85,70],[136,42],[219,81],[289,43],[335,73],[379,61],[403,71],[440,54],[502,86],[600,41]],3);
 const hills=rough([[0,85],[83,58],[198,97],[261,83],[346,109],[429,99],[490,82],[555,62],[600,89]],2);
 const grove=list(220,i=>[i*2.8,111-24*Math.pow(Math.abs(i/110-1),2)+Math.sin(i*.07)*4,3+random()*10]);
 const near=list(140,()=>{const right=random()>.5,d=random()**1.5;return [right?600-d*154:d*216,156-d*4,10+random()*110*(1-d)**1.7];});
 function pine(x,y,h,color){
  const r=h*.19;
  ctx.fillStyle=color;ctx.fillRect(x-r*.09,y-h*.55,r*.18,h*.55);
  ctx.beginPath();
  for(let i=0;i<5;i++){
   const top=y-h+i*h*.145,w=r*(.36+.16*i),bottom=top+h*.31;
   ctx.moveTo(x,top);ctx.lineTo(x-w,bottom);ctx.lineTo(x-w*.47,bottom-h*.026);
   ctx.lineTo(x,bottom+h*.026);ctx.lineTo(x+w*.58,bottom-h*.028);ctx.lineTo(x+w,bottom);
  }
  ctx.fill();
 }
 let minute=0,seconds=0;
 function draw(m,t){
  minute=m;seconds=t;
  const hour=m/60%24,i=keys.findIndex(([k])=>k>hour),[a,from]=keys[i-1],[b,to]=keys[i];
  const colors=from.map((c,n)=>mix(c,to[n],(hour-a)/(b-a)));
  const [top,mid,haze,rock,shade,wood,ink,snow]=colors.map(rgb);
  const night=clamp((Math.abs(hour-12)-5.8)/1.8);
  ctx.fillStyle=fade(0,108,[top,mid,haze]);ctx.fillRect(0,0,W,H);
  if(night){
   for(const [x,y,r,p] of stars){
    ctx.globalAlpha=night*(.64+.33*Math.sin(t*1.7+p));oval(x,y,r*aspect,r,'#fff7fa');
    if(r>1.12)poly([[x-4,y],[x-.65,y-.6],[x,y-5],[x+.65,y-.6],[x+4,y],[x+.65,y+.6],[x,y+5],[x-.65,y+.6]],'#ffffff');
   }
   const k=(t%11-3)/1.2;
   if(k>0&&k<1){
    ctx.globalAlpha=night*Math.sin(k*Math.PI);
    const x=480-k*125,y=6+46*k;
    const trail=ctx.createLinearGradient(x,y,x+55,y-20);
    trail.addColorStop(0,'#fff');trail.addColorStop(1,'#ffffff00');
    poly([[x,y],[x+55,y-21],[x+55,y-19]],trail);
   }
   ctx.globalAlpha=1;
  }
  const lunar=hour<6||hour>=18;
  const u=lunar?((hour+6)%24)/12:(hour-6)/12;
  const x=285+u*128,y=78-48*Math.sin(Math.PI*u);
  const visibility=clamp(Math.min(u,1-u)*24);
  ctx.globalAlpha=visibility;
  const disk=lunar?'#fff8db':'#fff6cc';
  ctx.save();ctx.translate(x,y);ctx.scale(aspect,1);
  glow(0,0,lunar?56:91,lunar?'#c2c6ff88':'#ffe2a4cc');
  oval(0,0,30,30,'#fffbd91c');oval(0,0,23,23,'#fffbe120');
  oval(0,0,18,18,disk);
  if(lunar){
   for(const [cx,cy,r] of [[-8,-6,4],[7,5,3],[4,10,1.7],[-3,3,2]])oval(cx,cy,r,r,'#dfd6cc77');
  }
  ctx.restore();ctx.globalAlpha=1;
  for(const [start,h,w,speed] of clouds){
   const v=(start+t*speed)%(W+220)-110;
   ctx.globalAlpha=.31-night*.18;
   poly([[v-w,h],[v-w*.2,h-2],[v,h-5],[v+w*.16,h-4],[v+w*.27,h-2],[v+w,h+1],[v,h+2]],snow);
   oval(v+w*.25,h+5,w*.3,.7,snow);
  }
  ctx.globalAlpha=1;
  const fillRange=(line,color)=>poly([...line,[600,water],[0,water]],color);
  fillRange(far,fade(35,104,[rock,haze]));
  fillRange(range,fade(25,110,[rock,shade]));
  for(let n=1;n<peaks.length-1;n+=2){
   const [px,py]=peaks[n], [rx,ry]=peaks[n+1], [lx,ly]=peaks[n-1];
   const depth=Math.min(19,(ry-py)*.57,(ly-py)*.68);
   poly([[px,py],[rx,ry],[rx+17,110],[px+24,110],[px+16,py+30],[px+4,py+18],[px+8,py+14]],shade);
   if(depth>7){
    const l=(px-lx)*depth/(ly-py),r=(rx-px)*depth/(ry-py);
    poly([[px,py-1],[px+r,py+depth],[px+r*.34,py+depth*.6],[px+4,py+depth*1.2],[px-2,py+depth*.52],[px-l*.6,py+depth*1.22],[px-l*.49,py+depth*.75],[px-l,py+depth]],snow);
   }
  }
  // A small flock follows the valley, with a slightly different wingbeat per bird.
  if(night<1){
   ctx.globalAlpha=(1-night)*.83;
   for(let n=0;n<5;n++){
    const bx=(t*19+304)%710-48-Math.abs(n-2)*12,by=55+(n-2)*4+Math.sin(t+n)*1.6;
    const wing=2.2*Math.sin(t*6+n*2)-.7;
    poly([[bx-4,by+wing],[bx,by],[bx+4,by+wing],[bx,by+1.65]],wood);
   }
   ctx.globalAlpha=1;
  }
  fillRange(hills,fade(66,114,[shade,rock]));
  for(const [gx,gy,h] of grove)pine(gx,gy,h,wood);
  fillRange(grove.map(([gx,gy])=>[gx,gy-1]),wood);
  ctx.fillStyle=fade(94,115,['#ffffff00',haze]);ctx.globalAlpha=.26;ctx.fillRect(0,94,W,21);ctx.globalAlpha=1;
  ctx.fillStyle=fade(water,H,[haze,rock,shade]);ctx.fillRect(0,water,W,H-water);
  for(const [sx,d,w,p] of ripples){
   ctx.globalAlpha=.16+.12*Math.sin(p+t*2);
   ctx.fillStyle=p<3?wood:snow;ctx.fillRect(sx+3*Math.sin(t+p),water+d,w,.75);
  }
  for(let n=0;n<21;n++){
   const w=4+(21-n)*(.6+.49*Math.sin(t*1.8+n*9));
   ctx.globalAlpha=visibility*(.55-n*.021);ctx.fillStyle=disk;ctx.fillRect(x-w+Math.sin(t+n)*5,water+n*1.8,2*w,1.1);
  }
  ctx.globalAlpha=1;
  // A lit cabin on the headland.
  poly([[374,121],[432,111],[507,108],[600,79],[600,130]],wood);
  for(const [tx,ty,th] of [[415,116,32],[431,115,48],[484,116,35],[507,111,66],[534,108,54]])pine(tx,ty,th,ink);
  ctx.fillStyle=ink;ctx.fillRect(445,99,30,17);ctx.fillRect(465,82,5,14);
  poly([[439,101],[451,87],[469,87],[480,101]],ink);
  poly([[441,100],[451,87],[461,100],[461,116],[441,116]],wood);
  poly([[451,86],[470,86],[481,100],[461,100]],shade);
  poly([[438,101],[450,85],[471,85],[473,88],[451,88],[441,101]],snow);
  const lit=clamp((Math.abs(hour-12)-4.4)/1.6);
  for(const wx of [446,453,465,471]){
   ctx.fillStyle=rgb(mix(colors[4],[255,207,121],lit));ctx.fillRect(wx,104,3,5);
   if(lit){ctx.globalAlpha=lit;glow(wx+1,106,10,'#ffad4d99');}
  }
  for(let n=0;n<6;n++){
   const k=(t*.23+n/6)%1;
   ctx.globalAlpha=(1-k)*.38;
   oval(467+14*k+Math.sin(t+k*6)*2,82-k*26,2+4*k,2+3*k,snow);
   ctx.globalAlpha=lit*(.5-.07*n);ctx.fillStyle='#ffd292';
   ctx.fillRect(448+Math.sin(t*2+n)*4,123+n*1.9,8+n,1);
  }
  ctx.globalAlpha=1;
  poly([[0,111],[72,121],[125,137],[219,146],[276,156],[0,156]],wood);
  poly([[0,128],[109,135],[244,156],[0,156]],ink);
  poly([[418,156],[534,134],[600,119],[600,156]],ink);
  for(const [px,py,h] of near)pine(px,py,h,ink);
  if(night){
   for(let n=1;n<=15;n++){
    ctx.globalAlpha=night*(.5+.49*Math.sin(t*1.8+n*35));
    const fx=(n%2?0:445)+(n*147)%154+5*Math.sin(t*.7+n),fy=113+n*53%40+3*Math.cos(t+n);
    glow(fx,fy,5,'#ffdb6599');oval(fx,fy,1,1,'#fff1a3');
   }
   ctx.globalAlpha=1;
  }
 }
 resize();
 new ResizeObserver(()=>{resize();draw(minute,seconds);}).observe(host);
 return draw;
}

// The product preview is entirely local. It never starts a setup or sends a command.
(()=>{
 const demo=$('.sync-tour');if(!demo)return;
 const skip=$('#tour-skip'),chat=$('#tour-chat'),ring=$('.tour-time circle:last-of-type');
 const text=(sel,value)=>{const node=demo.querySelector(sel);if(node.textContent!==value)node.textContent=value;};
 const elapsed=m=>m===0?'Just now':(m>=60?Math.floor(m/60)+'h':'')+(m%60?m%60+'m':'');
 // One virtual server clock drives the schedule, the Discord message and the receipt.
 const wait=8000,reply=wait+1100,sync=reply+650,end=sync+2900;
 const sky=createTourSky(demo.querySelector('.tour-art'));
 let time=5400,last=960,account=1,previous=performance.now(),phase='',sceneryTime=0;
 function paint(){
   const sending=time>=wait&&time<reply,received=time>=reply,confirmed=time>=sync;
   const minutes=Math.min(120,Math.floor(time*120/wait));
   const at=last+minutes,num=account%3+1,shown=time>=wait?num:account;
   const step=confirmed?'confirmed':received?'reply':sending?'sending':'waiting';
   if(phase!==step){
     phase=step;demo.dataset.phase=phase;
     text('#tour-state',confirmed?'Confirmed':sending||received?'Checking':'Running');
     text('#tour-note',confirmed?'Dashboard updated':received?'Discord confirmed the bump':sending?'Waiting for DISBOARD…':'Next up · Account '+num);
     text('#tour-skip',confirmed?'Replay':'Skip to bump');
     text('.dc-mini',String(shown));text('.dc-reply b','Account '+shown);
     text('.dc-head time',clock(time>=wait?last+120:last));
     chat.querySelector('.dc-mini').className='dc-mini avatar-'+['one','two','three'][shown-1];
   }
   const left=confirmed?120:120-minutes;
   text('#tour-now',clock(at));
   text('#tour-next',sending||received&&!confirmed?'Bumping…':'in '+(left>=60?Math.floor(left/60)+'h ':'')+(left%60?(left>=60?' ':'')+left%60+'m':''));
   text('#tour-last',confirmed||!minutes?'Just now':elapsed(minutes)+' ago');
   ring.setAttribute('stroke-dasharray',(confirmed?0:Math.min(100,time/wait*100))+' 100');
   sky(last+Math.min(120,time*120/wait),sceneryTime);
 }
 skip.addEventListener('click',()=>{
   if(paused&&time>=wait&&time<sync)time=sync;
   else if(time>=sync){time=0;}
   else time=paused||time>=wait?sync:wait;
   previous=performance.now();paint();
 });
 function tick(){
   const now=performance.now(),delta=Math.min(200,now-previous);previous=now;
   if(paused||document.hidden||!inView('.hero-visual'))return;
   sceneryTime+=delta/1000;time+=delta;
   if(time>=end){last=(last+120)%1440;account=account%3+1;time=0;}
   paint();
 }
 paint();
 let skyFrame=0;
 function animate(now){
   if(now-previous>=1000/30-1)tick();
   skyFrame=requestAnimationFrame(animate);
 }
 new IntersectionObserver(([item])=>{
   cancelAnimationFrame(skyFrame);
   previous=performance.now();
   if(item.isIntersecting)skyFrame=requestAnimationFrame(animate);
 }).observe(demo);
})();
(()=>{
 const button=$('.home-v2 .nav-toggle'),nav=$('#site-links'); if(!button||!nav)return;
 const phone=matchMedia('(max-width:960px)'),support=$('.bumpy-support-float');
 function openMenu(open){button.setAttribute('aria-expanded',String(open));nav.classList.toggle('open',open);}
 function layout(){
   openMenu(false);
   if(!support)return;
   if(phone.matches)button.before(support);else document.body.append(support);
 }
 button.addEventListener('click',()=>openMenu(button.getAttribute('aria-expanded')!=='true'));
 document.addEventListener('click',e=>{if(!button.contains(e.target))openMenu(false);});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){openMenu(false);button.focus();}});
 phone.addEventListener('change',layout);layout();
})();
