'use strict';
let data=null, page=location.pathname==='/requests'?'requests':location.pathname==='/billing'?'billing':'overview', scope='', filter='', csrf='', polling=false, spacingCustomer='',customerFilter='';
let teamScope=(()=>{try{return sessionStorage.getItem('bumpy-team-view')||'';}catch{return '';}})(),teamData=null,teamLoading=false,teamError='',pendingInvite=(()=>{try{return sessionStorage.getItem('bumpy-team-invite')||'';}catch{return '';}})();
if(location.pathname==='/team/join'){const c=new URLSearchParams(location.search).get('code')||'';if(c){pendingInvite=c;try{sessionStorage.setItem('bumpy-team-invite',c);}catch{}}history.replaceState(null,'','/dashboard');}
function setTeam(v){teamScope=v||'';teamData=null;try{if(teamScope)sessionStorage.setItem('bumpy-team-view',teamScope);else sessionStorage.removeItem('bumpy-team-view');}catch{}}
const root=document.querySelector('#app'), dialog=document.querySelector('#dialog');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brand='<div class="brand"><span class="brand-mark"><img src="/ghost.png" alt="Bumpy ghost"></span>bumpy</div>';
const isAdmin=()=>data?.user.role==='admin';
const hasAdminAccess=()=>data?.admin?.role==='admin';
const isAdvanced=()=>data?.user.customer_mode==='advanced';
// Simple server cards unless the viewer chose Detailed cards (admins and advanced customers start detailed).
function cardPref(){try{return localStorage.getItem('bumpy-card-view');}catch{return null;}}
const detailed=()=>{const p=cardPref();return p?p==='detailed':(isAdmin()||isAdvanced());};

const discordInvite='https://discord.gg/7ZsnHAt8jt';
function discordLinks(){return '<div class="discord-links"><a class="discord-button buy" href="/purchase?more=1">Get more slots →</a><a class="discord-button" href="'+discordInvite+'" target="_blank" rel="noopener noreferrer">Get support ↗</a></div>';}
const sortChoices={
 servers:[['newest','Newest added',x=>x.created_at,true],['oldest','Oldest added',x=>x.created_at],['name','Name: A–Z',x=>x.name],['name_desc','Name: Z–A',x=>x.name,true],['customer','Customer: A–Z',x=>customerName(x.customer_id)],['next','Next bump: soonest',x=>x.projected_due||null],['last','Last bump: most recent',x=>x.last_success||null,true],['waiting','Longest since bump',x=>x.last_success||0],['attention','Needs attention first',x=>['blocked','retry'].includes(x.state)?0:1],['active','Active first',x=>Number(x.active),true],['accounts','Most accounts',x=>x.accounts.length,true]],
 customers:[['newest','Newest added',x=>x.created_at,true],['oldest','Oldest added',x=>x.created_at],['name','Name: A–Z',x=>x.display_name],['name_desc','Name: Z–A',x=>x.display_name,true],['username','Username: A–Z',x=>x.username],['servers','Most servers',x=>data.servers.filter(v=>v.customer_id===x.id).length,true],['fewest','Fewest servers',x=>data.servers.filter(v=>v.customer_id===x.id).length],['active','Active first',x=>Number(x.active),true],['inactive','Inactive first',x=>Number(x.active)],['spacing','Shortest spacing',x=>x.effective_gap]],
 tokens:[['working','Working first',x=>({ready:0,untested:1,unavailable:2,checking:3,no_access:4,verification_required:5,invalid:6}[x.status]??7)],['newest','Newest added',x=>x.created_at,true],['oldest','Oldest added',x=>x.created_at],['name','Account name: A–Z',x=>x.label],['name_desc','Account name: Z–A',x=>x.label,true],['available','Available first',x=>x.pool_state==='available'?0:1],['attention','Needs attention first',x=>x.pool_state==='needs_attention'?0:1],['assigned','Assigned first',x=>x.assignments.length?0:1],['servers','Most linked servers',x=>x.assignments.length,true],['checked','Most recently checked',x=>x.checked_at||null,true],['status','Login status: A–Z',x=>x.status]],
 activity:[['newest','Newest first',x=>x.created_at,true],['oldest','Oldest first',x=>x.created_at],['type','Event type: A–Z',x=>x.kind],['customer','Customer: A–Z',x=>customerName(x.customer_id)],['server','Server: A–Z',x=>data.servers.find(v=>v.id===x.server_id)?.name||null],['actor','Changed by: A–Z',x=>x.actor]],
 accounts:[['oldest','Added order',x=>x.created_at],['newest','Newest added',x=>x.created_at,true],['name','Name: A–Z',x=>x.display_name||x.username||x.label],['name_desc','Name: Z–A',x=>x.display_name||x.username||x.label,true],['status','Status: A–Z',x=>x.status],['attention','Needs attention first',x=>['invalid','verification_required','no_access'].includes(x.status)?0:1],['ready','Ready first',x=>x.status==='ready'?0:1]]
};
const sortMemory={};
function sortKey(group){return 'bumpy-sort:'+data.user.id+':'+group;}
function selectedSort(group){const key=sortKey(group);let value=sortMemory[key];if(!value)try{value=localStorage.getItem(key);}catch{}return sortChoices[group].some(o=>o[0]===value)?value:sortChoices[group][0][0];}
function sortedRows(group,rows,lookup){const option=sortChoices[group].find(o=>o[0]===selectedSort(group)),get=lookup&&['customer','servers','fewest'].includes(option[0])?lookup:option[2],direction=option[3]?-1:1;return [...rows].sort((a,b)=>{const av=get(a),bv=get(b);if(av==null||bv==null)return av==null?(bv==null?String(a.id).localeCompare(String(b.id)):1):-1;const order=typeof av==='number'?av-bv:String(av).localeCompare(String(bv),undefined,{numeric:true,sensitivity:'base'});return order*direction||String(a.id).localeCompare(String(b.id));});}
function sortControl(group){return '<label class="sort-control">Sort by<select aria-label="Sort '+group+' by" data-sort="'+group+'">'+sortChoices[group].filter(([key])=>isAdmin()||key!=='customer').map(([key,label])=>'<option value="'+key+'" '+(selectedSort(group)===key?'selected':'')+'>'+label+'</option>').join('')+'</select></label>';}
function saveSort(select){const key=sortKey(select.dataset.sort);sortMemory[key]=select.value;try{localStorage.setItem(key,select.value);}catch{}}
root.addEventListener('change',event=>{if(event.target.matches('[data-purchase-pick]')){const id=event.target.dataset.purchasePick;if(event.target.checked)purchasePicked.add(id);else purchasePicked.delete(id);render();return;}if(event.target.matches('[data-token-view]')){tokenView=event.target.value;render();return;}if(event.target.matches('[data-sort]')){saveSort(event.target);render();root.querySelector('[data-sort="'+event.target.dataset.sort+'"]')?.focus();}});

function date(ts){return ts?new Date(ts).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'Not confirmed yet';}
function ago(ts){if(!ts)return 'Not confirmed yet';const m=Math.max(0,Math.floor((Date.now()-ts)/60000));return m<1?'Just now':m<60?m+'m ago':m<1440?Math.floor(m/60)+'h ago':Math.floor(m/1440)+'d ago';}
const NEEDS_YOU=['invite','choose','add_bot','approve','channel','channel_found','rejoin','permissions','bot_missing','listing','command'],BUMPY_WORKING=['joining','checking','detecting','restocking'];
function cardState(s){if(s.state==='blocked')return 'blocked';const st=s.setup?.stage;if(!s.paused_by_customer&&NEEDS_YOU.includes(st))return 'blocked';if(!s.paused_by_customer&&BUMPY_WORKING.includes(st))return 'setting_up';return s.active?s.state:'paused';}
function badge(value){const labels={setting_up:'Setting up',billing_suspended:'Payment required',needs_attention:'Needs attention',available:'Available',assigned:'Assigned',checking:'Checking login',awaiting_confirmation:'Checking bump',blocked:'Needs attention',retry:'Retrying',no_access:'No access',verification_required:'Verify account',invalid:'Invalid account',scheduled:'Scheduled',confirmed:'Bumped',ready:'Ready',paused:'Paused',untested:'Not checked',attempt:'Bump sent',login:'Signed in',diagnostics:'Check',notice:'Message sent',settings:'Settings',server:'Server',cooldown:'Cooldown',service:'DISBOARD issue',spacing:'Spacing',channel:'Channel'};return '<span class="badge '+esc(value)+'">'+esc(labels[value]||value.replaceAll('_',' '))+'</span>';}
function toast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.remove('visible');void el.offsetWidth;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),5000);}
let activeRequests=0,lastRenderKey='';
async function api(url,method='GET',body,quiet=false){
 if(!quiet){activeRequests++;document.body.classList.add('network-busy');}
 try{return await request(url,method,body);}finally{if(!quiet&&--activeRequests===0)document.body.classList.remove('network-busy');}
}
async function request(url,method='GET',body){
 let res;try{res=await fetch(url,method==='GET'&&body===undefined?{headers:{'X-CSRF-Token':csrf}}:{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:body===undefined?undefined:JSON.stringify(body)});}catch{throw new Error(method==='GET'?'Could not refresh the dashboard. Check your connection.':'Could not confirm the result. Refresh and check whether the change saved before trying again.');}
 let result;try{result=await res.json();}catch{throw new Error('The website returned an unexpected response (HTTP '+res.status+'). Refresh and check before retrying.');}
 if(!res.ok){if(res.status===401&&url!=='/api/login'){data=null;login();}throw new Error(result.error||'Request failed.');}return result;
}
function login(){
 lastRenderKey='';setTeam('');
 const ok='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
 root.innerHTML='<div class="login lx"><section class="login-art"><a class="lx-brand" href="/" aria-label="Bumpy home">'+brand+'</a>'
  +'<div class="login-copy lx-copy"><img class="lx-ghost" src="/ghost.png" alt="" width="88" height="88"><h1>Your servers keep<br><span>bumping.</span></h1>'
  +'<p>Every confirmed bump, what’s next, and anything that needs you, in one place.</p>'
  +'<div class="lx-live" id="lx-live" hidden><i aria-hidden="true"></i><b data-lx-count>0</b><span>estimated bumps since launch</span></div></div>'
  +'<a class="lx-home" href="/">← Back to home</a><div class="lx-lang"><button type="button" class="lang-btn" data-lang-menu aria-haspopup="menu" aria-expanded="false" aria-label="Language">'+ico('globe')+'<span data-lang-code>EN</span></button></div></section>'
  +'<section class="login-form"><form id="login-form"><h2>Welcome back</h2><p class="help">Sign in to your Bumpy dashboard.</p><div id="discord-login-option"></div>'
  +'<label>Username<input name="username" required autocomplete="username" maxlength="64" spellcheck="false" autocapitalize="off"></label>'
  +'<label>Password<span class="lx-pass"><input type="password" name="password" required autocomplete="current-password" maxlength="256"><button type="button" class="lx-eye" aria-label="Show password" aria-pressed="false">Show</button></span></label>'
  +'<p class="lx-caps" hidden>⇪ Caps Lock is on.</p><p class="error" id="login-error" role="alert"></p><p class="login-status" role="status" aria-live="polite"></p>'
  +'<button class="primary lx-submit" type="submit"><span class="lx-label">Sign in to dashboard</span><span class="lx-arrow" aria-hidden="true">→</span></button>'
  +'<p class="lx-links"><a href="'+discordInvite+'" target="_blank" rel="noopener noreferrer">Forgot your login?</a><span aria-hidden="true">·</span><a href="/purchase?trial=1">New here? Start a free trial →</a></p></form></section></div>';
 mountDiscordLogin();
 if(pendingInvite)document.querySelector('#login-form h2')?.insertAdjacentHTML('afterend','<p class="team-login-note">👋 Sign in to accept your team invite. No Bumpy login yet? Continue with Discord and one is made for you.</p>');
 const form=document.querySelector('#login-form'),user=form.username,pass=form.password,eye=form.querySelector('.lx-eye'),caps=form.querySelector('.lx-caps'),submit=form.querySelector('.lx-submit'),label=submit.querySelector('.lx-label');
 setTimeout(()=>{if(!document.activeElement||document.activeElement===document.body)user.focus();},350);
 eye.onclick=()=>{const show=pass.type==='password';pass.type=show?'text':'password';eye.textContent=show?'Hide':'Show';eye.setAttribute('aria-pressed',String(show));eye.setAttribute('aria-label',show?'Hide password':'Show password');pass.focus();};
 const capsCheck=e=>{if(e.getModifierState)caps.hidden=!e.getModifierState('CapsLock');};pass.addEventListener('keydown',capsCheck);pass.addEventListener('keyup',capsCheck);pass.addEventListener('blur',()=>{caps.hidden=true;});
 for(const i of [user,pass])i.addEventListener('input',()=>{form.querySelector('#login-error').textContent='';form.classList.remove('lx-bad');});
 form.onsubmit=async event=>{event.preventDefault();if(submit.disabled)return;
  if(!user.value.trim()||!pass.value){form.querySelector('#login-error').textContent='Enter your username and password.';form.classList.remove('lx-shake');void form.offsetWidth;form.classList.add('lx-shake','lx-bad');(user.value.trim()?pass:user).focus();return;}
  submit.disabled=true;submit.classList.add('loading');label.textContent='Signing in…';form.setAttribute('aria-busy','true');
  try{const result=await api('/api/login','POST',Object.fromEntries(new FormData(form)));csrf=result.csrf;submit.classList.add('lx-done');label.textContent='Opening your dashboard…';form.querySelector('.login-status').textContent='Signed in. Loading your servers…';const still=matchMedia('(prefers-reduced-motion: reduce)').matches;document.querySelector('.lx')?.classList.add('lx-leaving');if(!still)await new Promise(r=>setTimeout(r,240));await refresh();if(!still){root.classList.add('dash-in');setTimeout(()=>root.classList.remove('dash-in'),450);}}
  catch(e){const error=document.querySelector('#login-error');if(error)error.textContent=e.message;const status=document.querySelector('.login-status');if(status)status.textContent='';form.classList.remove('lx-shake');void form.offsetWidth;form.classList.add('lx-shake','lx-bad');pass.select?.();}
  finally{if(submit.isConnected){submit.disabled=false;submit.classList.remove('loading');if(!submit.classList.contains('lx-done'))label.textContent='Sign in to dashboard';}form.removeAttribute('aria-busy');}};
 loginLive();
}
// The login page's left side: the real bump total (counting up) and an example bump feed.
function loginLive(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 fetch('/api/stats').then(r=>r.ok?r.json():null).then(d=>{const box=document.querySelector('#lx-live');if(!box||!d?.bumps_total)return;const el=box.querySelector('[data-lx-count]'),to=d.bumps_total,fmt=v=>Math.round(v).toLocaleString('en-US')+'+';box.hidden=false;if(reduced){el.textContent=fmt(to);return;}const start=performance.now();const tick=now=>{const p=Math.min((now-start)/1600,1);el.textContent=fmt(to*(1-Math.pow(1-p,4)));if(p<1&&el.isConnected)requestAnimationFrame(tick);};requestAnimationFrame(tick);}).catch(()=>{});
 const feed=document.querySelector('#lx-feed');if(!feed)return; // (example feed removed from the login page)
 const names=['Moonlight Lounge','Pixel Playground','The Greenhouse','Night Owls','Cozy Corner','Study Hub'];let n=0;
 const add=()=>{if(!feed.isConnected){clearInterval(timer);return;}const row=document.createElement('div');row.className='lx-row';row.innerHTML='<span class="lx-dot"></span><div><strong>Bump done!</strong><small>'+names[n++%names.length]+' · confirmed by DISBOARD</small></div><time>just now</time>';feed.prepend(row);[...feed.children].slice(1).forEach((r,i)=>{const t=r.querySelector('time');if(t)t.textContent=(i+1)*2+' min ago';});while(feed.children.length>3)feed.lastElementChild.remove();};
 add();add();add();const timer=reduced?0:setInterval(add,3200);
}
let lastSyncedAt=0;function syncNotice(message=''){let el=document.querySelector('#sync-notice');if(!el){el=document.createElement('div');el.id='sync-notice';el.setAttribute('role','status');document.body.prepend(el);}el.textContent=message;el.hidden=!message;}
let refreshSerial=0;
// Staff links select a directory and search only. Never impersonate a customer.
function staffTarget(){
 return /^#staff\/(servers|customers|billing)\/([\w-]{1,100})$/.exec(location.hash);
}
window.addEventListener('hashchange',()=>{if(staffTarget()&&data&&isAdmin())refresh();});
async function refresh({quiet=false}={}){
 const target=!scope&&!teamScope&&staffTarget();
 if(target)page=target[1];
 const before=data, serial=++refreshSerial;
 const query=scope?'?customer='+encodeURIComponent(scope):teamScope?'?team='+encodeURIComponent(teamScope):page==='overview'?'?view=overview':'';
 try{
   const result=await api('/api/dashboard'+query,'GET',undefined,quiet);
   if(serial!==refreshSerial)return;
   data=result;
   if(target&&isAdmin()){
    const id=target[2];
    if(page==='servers'){filter=id;Object.assign(listViews.servers,{owner:'',state:'all',page:1});}
    if(page==='customers'){customerFilter=id;Object.assign(listViews.customers,{state:'all',page:1});}
    if(page==='billing'){billView='customers';billingFilter='all';billMethod='';billingSearch=id;billOpen=id;billIndex=0;}
    history.replaceState(null,'',location.pathname+location.search);
   }else if(target){page='overview';history.replaceState(null,'',location.pathname+location.search);}
   }catch(e){if(serial!==refreshSerial)return;if(scope||!teamScope||!/team/i.test(e.message))throw e;setTeam('');toast(e.message);data=await api('/api/dashboard','GET',undefined,quiet);}csrf=data.csrf;lastSyncedAt=Date.now();syncNotice();render();maybeTeamInvite();try{if((before?.team_view?.owner_id||'')===(data.team_view?.owner_id||''))celebrateChanges(before,data);}catch{}}
// Bumping started for a new setup, or its first bump was confirmed: celebrate once per server (remembered in this browser).
function celebrateChanges(before,next){
 if(!next?.servers||next.user?.role==='admin'&&!next.impersonating)return;
 let seen;try{seen=new Set(JSON.parse(localStorage.getItem('bumpy-celebrated')||'[]'));}catch{seen=new Set();}
 const remember=key=>{seen.add(key);try{localStorage.setItem('bumpy-celebrated',JSON.stringify([...seen].slice(-200)));}catch{}};
 for(const s of next.servers){
  const p=before?.servers?.find(v=>v.id===s.id);
  if(p&&!p.last_success&&s.last_success&&!seen.has(s.id+':first')){remember(s.id+':first');remember(s.id+':start');celebrate('First bump confirmed!',s.name+' was just bumped. Bumpy keeps it going from here.');return;}
  if(p&&!p.active&&s.active&&!s.last_success&&!seen.has(s.id+':start')){remember(s.id+':start');celebrate(s.name+' is bumping!','Setup is done. Your first bump follows the normal cooldown.');return;}
  if(!before&&s.last_success&&Date.now()-s.last_success<30*60000&&Date.now()-s.created_at<3*86400000&&!seen.has(s.id+':first')){remember(s.id+':first');remember(s.id+':start');celebrate('First bump confirmed!',s.name+' was just bumped. Bumpy keeps it going from here.');return;}
 }
}
function customerName(id){return data.customers.find(c=>c.id===id)?.display_name||'Service';}
function heading(title,description,action=''){return '<div class="page-heading"><div><h1>'+title+'</h1><p>'+description+'</p></div><div class="actions">'+action+'</div></div>';}
function identityImage(url,label,kind='server-icon'){
 const allowed=typeof url==='string' && url.startsWith('https://cdn.discordapp.com/');
 return allowed?'<img class="'+kind+'" src="'+esc(url)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'<span class="'+kind+'">'+esc(label.slice(0,2).toUpperCase())+'</span>';
}
function modeLabel(s){if(s.bumper_mode==='custom'){const p=(data.presets||[]).find(p=>p.application_id===s.application_id&&p.command_name===s.command_name&&p.interval_minutes===s.interval_minutes);return (p?p.name:'Custom command')+' · '+s.interval_minutes+' min';}return s.bumper_mode==='disboard_pro'?(s.effective_mode==='disboard'?'DISBOARD Pro · normal timing':'DISBOARD Pro · acceleration enabled'):s.bumper_mode==='custom'?'Custom · '+s.interval_minutes+' min':'DISBOARD · 120 min';}
function timingSummary(c,servers=data.servers){const rows=servers.filter(s=>s.customer_id===c.id&&s.active&&s.bumper_mode!=='custom'),groups=new Set(rows.filter(s=>s.spacing_enabled!==0).map(s=>s.spacing_group_id||'')),solo=rows.filter(s=>s.spacing_enabled===0).length;return rows.length?groups.size+' spacing group'+(groups.size===1?'':'s')+(solo?' · '+solo+' independent':''):'Independent command timing';}
function spacingOverview(){
 const c=data.customers.find(c=>c.id===spacingCustomer)||data.customers[0];
 if(!c)return null;
 const config=c.spacing||{groups:[{id:'',name:'Main group'}],limit:1,unlocked:0};
 const groups=config.groups.map((g,i)=>({...g,color:'group-color-'+(i%12),rows:[]}));
 const byId=new Map(groups.map(g=>[g.id,g]));
 let independent=0;
 for(const server of data.servers){
  if(server.customer_id!==c.id)continue;
  const group=byId.get(server.spacing_group_id||'');
  if(!group||server.bumper_mode==='custom'||server.spacing_enabled===0||server.spacing_enabled===false)independent++;
  else group.rows.push(server);
 }
 return {c,config,groups,independent};
}
let spacingObserver;
function bindSpacingPreview(){
 spacingObserver?.disconnect();
 const track=root.querySelector('.sg-preview .timing-flow'),nav=root.querySelector('.sg-nav');
 if(!track||!nav)return;
 const [back,next]=nav.children;
 function update(){
  const max=track.scrollWidth-track.clientWidth;
  nav.hidden=max<=1;
  back.disabled=track.scrollLeft<=1;
  next.disabled=track.scrollLeft>=max-1;
 }
 for(const button of [back,next])button.onclick=()=>track.scrollBy({left:(button===next?1:-1)*track.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 track.onscroll=update;
 spacingObserver=new ResizeObserver(update);
 spacingObserver.observe(track);
 update();
}
let spacingPreviewKey='';
function spacingCadence(c,mode,count){
 const pro=mode==='disboard_pro',gap=pro?c.pro_gap_minutes:c.gap_minutes;
 return (pro?'Pro':'Standard')+' &middot; '+(count===1?'Own cooldown':Math.round((gap||(pro?30:120)/count)*10)/10+' min apart');
}
function spacingDisclosure(){
 const overview=spacingOverview();
 if(!overview)return '';
 const {c,groups,independent}=overview;
 const schedules=[];
 for(const group of groups){
  for(const mode of ['disboard','disboard_pro']){
   const active=group.rows.filter(s=>s.active&&(s.effective_mode||s.bumper_mode)===mode);
   if(!active.length)continue;
   schedules.push({group,mode,count:active.length,key:group.id+'-'+mode,due:Math.min(...active.map(s=>s.projected_due||Infinity))});
  }
 }
 const selected=schedules.find(x=>x.key===spacingPreviewKey)||schedules.slice().sort((a,b)=>a.due-b.due)[0];
 const keys=schedules.map(x=>{
  const label=esc(x.group.name)+(x.mode==='disboard_pro'?' &middot; Pro':'');
  return '<button type="button" class="sg-key '+x.group.color+'" data-schedule="'+esc(x.key)+'" aria-pressed="'+(x===selected)+'"><span class="group-dot"></span><span class="sg-name" title="'+label+'">'+label+'</span><b>'+x.count+'<span class="sg-unit"> active</span></b></button>';
 }).join('');
 const inactive=groups.reduce((n,g)=>n+g.rows.length,0)-schedules.reduce((n,x)=>n+x.count,0);
 const info=[inactive?inactive+' unscheduled':'',independent?independent+' independent':''].filter(Boolean).join(' &middot; ');
 const flow=selected?timingFlow(c,selected.mode,selected.group.id,true):'';
 return '<section class="sg-shell"><details class="cs-spacing" data-section="cs-spacing"><summary><span class="sg-top">'+ico('gear')+'Spacing groups <span class="sg-action"><span>Manage timing</span><span>Close</span></span></span></summary>'+spacingPanel(overview,true)+'</details>'+
 '<div class="sg-preview '+(selected?.group.color||'')+'"><div class="sg-list">'+keys+(info?'<span class="sg-empty">'+info+'</span>':'')+'</div>'+
 (flow?'<div class="sg-caption">'+spacingCadence(c,selected.mode,selected.count)+'<span class="sg-nav" hidden><button type="button" aria-label="Previous servers">&larr;</button><button type="button" aria-label="Next servers">&rarr;</button></span></div>'+flow:'<p class="flow-caption">'+(selected?'Waiting for the next bump estimate.':independent&&!inactive?'These setups follow their own cooldowns.':'Your bump order will appear when auto spacing is active.')+'</p>')+'</div></section>';
}
function spacingPanel(overview=spacingOverview(),compact=false){
 if(!overview)return '';
 const {c,config,groups}=overview;
 return '<section class="panel spacing-studio"><div class="panel-head"><div>'+(compact?'':'<h2>Spacing groups</h2>')+'<p>Servers take turns within each group. Standard and Pro run on separate schedules.</p></div><div class="actions">'+(isAdmin()?'<label>Customer<select id="spacing-customer">'+data.customers.map(u=>'<option value="'+u.id+'" '+(u.id===c.id?'selected':'')+'>'+esc(u.display_name)+'</option>').join('')+'</select></label>':'')+'<button class="secondary" data-action="spacing" data-id="'+c.id+'">Timing settings</button></div></div><div class="spacing-grid">'+groups.map(g=>{
 const rows=g.rows;
 return '<article class="spacing-group '+g.color+'"><header><h3><span class="group-dot"></span>'+esc(g.name)+'</h3><button class="text-button" data-action="rename-group" data-id="'+c.id+'" data-group="'+esc(g.id)+'">Rename</button></header><small>'+rows.length+' server'+(rows.length===1?'':'s')+' · '+rows.filter(s=>s.active).length+' active</small>'+['disboard','disboard_pro'].map(mode=>{
 const active=rows.filter(s=>s.active&&(s.effective_mode||s.bumper_mode)===mode);
 return active.length?'<p class="group-cadence">'+spacingCadence(c,mode,active.length)+'</p>'+timingFlow(c,mode,g.id):'';
 }).join('')+'<div class="group-members">'+(rows.length?rows.map(s=>'<button class="group-member" data-action="server-timing" data-id="'+s.id+'">'+identityImage(s.icon_url,s.name)+'<span>'+esc(s.name)+'</span><small>Move ↗</small></button>').join(''):'<p class="help">Select Move on a server in another group to place it here.</p>')+'</div>'+(g.id?'<button class="text-button" data-action="delete-group" data-id="'+c.id+'" data-group="'+esc(g.id)+'">Move all to main & remove group</button>':'')+'</article>';
 }).join('')+'</div><div class="spacing-unlock"><div><strong>'+Math.max(0,config.groups.length-1)+' / '+config.unlocked+' extra groups in use</strong><p>Create a group, then select Move next to a server to change its schedule.</p></div><button class="primary" data-action="new-group" data-id="'+c.id+'" '+(config.groups.length-1>=config.unlocked?'disabled':'')+'>＋ Create group</button></div><p class="help independent-note">Spacing off? That server follows its own cooldown. Custom commands always run independently. Moving groups or switching spacing does not erase an existing wait.</p></section>';
}
function purchaseServers(){const n=data?.user.free_slots||0;return '<a class="add-more-servers" href="/purchase" title="Set up another server"><span>＋ '+(n?'Add a server':'Add more servers')+'</span><small>'+(n?n+' free slot'+(n===1?'':'s')+' · starts right away →':'Choose a plan & set up →')+'</small></a>';}
function timingFlow(c,mode,group='',preview=false){const rows=data.servers.filter(s=>s.customer_id===c.id&&s.spacing_enabled!==0&&s.spacing_enabled!==false&&(s.spacing_group_id||'')===group&&(s.effective_mode||s.bumper_mode)===mode&&s.active&&s.projected_due).sort((a,b)=>a.projected_due-b.projected_due);if(!rows.length)return '';return '<div class="timing-flow" '+(preview?'data-keep-scroll tabindex="0"':'')+' role="list"  aria-label="'+(mode==='disboard_pro'?'Pro':'Standard')+' projected bump order">'+(preview?rows:rows.slice(0,8)).map((server,i)=>{const gap=i?Math.max(0,Math.round((server.projected_due-rows[i-1].projected_due)/60000)):0;return (i?'<div class="flow-gap" aria-hidden="true">→<small>'+gap+' min</small>→</div>':'')+'<div class="flow-server" role="listitem">'+identityImage(server.icon_url,server.name)+'<strong>'+esc(server.name)+'</strong><time>'+date(server.projected_due)+'</time></div>';}).join('')+'</div>'+(!preview&&rows.length>8?'<small>Showing the next 8 of '+rows.length+' servers.</small>':'')+'<p class="flow-caption">Estimated order · confirmations, cooldowns and retries can change these times.</p>';}
// Everyone adds servers through the same page (free slots start right away); admins add from Customers.
function slotCards(){return isAdmin()||data.team_view?'':slotPanel();}
// Slots are what customers buy: each slot bumps one bot on one server.
function slotPanel(){
 const v=data?.user.slots;if(!v)return purchaseServers();
 const total=v.total||0,used=v.used||0,free=v.free||0;let title='Your slots',text,buttons;
 if(!total&&!v.method&&v.previously_paid){title='Choose a plan';text='Choose how many slots you need to continue.';buttons='<a class="primary small" href="/purchase?more=1">Choose a plan</a>';}
 else if(!total&&!data.servers.length&&!v.method&&!v.trial_claimed){title='Choose your first plan';text=v.trial_available?'Try one bot on one server free for 7 days, or choose a monthly plan.':v.trial_waiting?'You’re on the waitlist. We’ll email you when a spot opens.':'Trial spots are full. Join the waitlist or choose a monthly plan.';buttons=(v.trial_available?'<a class="primary small" href="/purchase?trial=1">Start free trial</a>':(!v.method&&!v.trial_claimed&&!v.trial_waiting?'<a class="secondary small" href="/purchase?trial=1">Notify me when trials reopen</a>':''))+'<a class="secondary small" href="/purchase">Choose a plan</a>';}
 else if(!total&&!v.method&&v.trial_claimed){title='Your trial has ended';text='Choose a monthly plan to continue.';buttons='<a class="primary small" href="/purchase?more=1">Choose a plan</a>';}
 else if(!total&&v.reactivate){title='Your subscription has ended';text=used?used+' saved setup'+(used===1?'':'s')+'. Choose a plan that covers them.':'No server setups are saved. Add servers after payment.';buttons='<a class="primary small" href="/purchase?more=1">Reactivate subscription</a><button class="secondary small" data-page="billing">Billing</button>';}
 else if(!total){text=esc(v.label||'Waiting for payment confirmation.');buttons='<button class="secondary small" data-page="billing">Billing</button><a class="secondary small" href="/purchase?more=1">Get more slots</a>';}
 else if(!data.servers.length&&free){title='Your slots are ready';text=total+' slot'+(total===1?'':'s')+' paid for. Add your first server whenever you’re ready; setup starts right away.';buttons=(v.restocking?'<button class="primary small" disabled>Add your first server</button>':'<a class="primary small" href="/purchase">Add your first server</a>')+'<a class="secondary small" href="/purchase?more=1">Get more slots</a>';}
 else{text=(used>=total?'All '+total+' slot'+(total===1?'':'s')+' in use':used+' of '+total+' in use · <strong>'+free+' free</strong>')+(v.method==='trial'&&v.due_date?' · free trial until '+esc(v.due_date):'');buttons=(free?(v.restocking?'<button class="primary small" disabled title="Restocking bump accounts">Set up a server</button>':'<a class="primary small" href="/purchase">Set up a server</a>'):'')+'<a class="secondary small" href="/purchase?more=1">'+(v.method==='trial'?'Choose a plan':'Get more slots')+'</a>';}
 const dots=total?'<div class="slot-dots" aria-hidden="true">'+Array.from({length:Math.min(Math.max(total,used),100)},(_,i)=>'<span class="'+(i<used?'used':'')+'"></span>').join('')+'</div>':'';
 const restock=(v.restocking||free>v.standard_capacity)&&free?'<p class="restock-note"><span class="restock-dot" aria-hidden="true"></span>We’re restocking. '+free+' unused slots remain on your plan. Current shared stock covers about '+Number(v.standard_capacity||0)+' more standard setups. Billing continues while you wait. Contact support for an extension.</p>':'';
 return '<section class="slots-panel"><div><h2>'+title+'</h2><p>'+text+'</p>'+dots+restock+'</div><div class="actions">'+buttons+'</div></section>';
}
function freeSlotCards(){const n=isAdmin()?0:Math.min(data?.user.slots?.free||0,6),r=data?.user.slots?.restocking;return Array.from({length:n},()=>r?'<div class="server-card free-slot restocking" aria-disabled="true"><span class="free-slot-plus">+</span><strong>Free slot</strong><small>Restocking accounts · back shortly</small></div>':'<a class="server-card free-slot" href="/purchase"><span class="free-slot-plus">+</span><strong>Free slot</strong><small>Set up a server →</small></a>').join('');}
// Admin lists share controls, not page positions. Keep complete data for editors and bulk actions.
const listViews = {
 servers:{page:1,size:12,sizes:[6,12,24,48],owner:'',state:'all',options:{all:'All servers',active:'Running',attention:'Needs attention',paused:'Paused',suspended:'Suspended'}},
 customers:{page:1,size:25,sizes:[10,25,50,100],state:'all',options:{all:'All customers',active:'Active',paused:'Paused',suspended:'Billing suspended',empty:'No servers'}}
};
function directoryPage(key,rows,query){
 const v=listViews[key], id=data.user.id, pref='bumpy-per-page:'+id+':'+key;
 if(v.user!==id){v.user=id;v.size=key==='servers'?12:25;try{const n=Number(localStorage.getItem(pref));if(v.sizes.includes(n))v.size=n;}catch{}}
 const signature=JSON.stringify([id,query,selectedSort(key),v.state,v.owner,v.size]);
 if(signature!==v.signature)v.page=1;
 v.signature=signature;
 const count=rows.length,pages=Math.max(1,Math.ceil(count/v.size));
 v.page=Math.max(1,Math.min(v.page,pages));
 const start=(v.page-1)*v.size;
 const range=(count?(start+1)+'–'+Math.min(start+v.size,count):'0')+' of '+count;
 const btn=(n,label,title)=>'<button type="button" class="secondary small" data-list="'+key+'" data-pg="'+n+'" aria-label="'+title+'" '+(n<1||n>pages||v.page===n?'disabled':'')+'>'+label+'</button>';
 const nav=pages===1?'':'<div class="dir-nav">'+btn(1,'«','First page')+btn(v.page-1,'‹','Previous page')+'<label>Page <select data-jump="'+key+'" aria-label="Jump to page">'+Array.from({length:pages},(_,i)=>'<option '+(i+1===v.page?'selected':'')+'>'+(i+1)+'</option>').join('')+'</select> of '+pages+'</label>'+btn(v.page+1,'›','Next page')+btn(pages,'»','Last page')+'</div>';
 const owner=v.owner?data.customers.find(c=>c.id===v.owner):null;
 const clear=query||v.state!=='all'||v.owner?'<button class="text-button" data-list-clear="'+key+'">Clear filters</button>':'';
 const top='<div class="dir-controls" tabindex="-1" data-dir="'+key+'">'+(owner?'<button class="secondary small" data-list-back>← Customers</button><strong>'+esc(owner.display_name)+'</strong>':'')+
 '<select data-list-state="'+key+'" aria-label="Filter '+key+'">'+Object.entries(v.options).map(([k,label])=>'<option value="'+k+'" '+(v.state===k?'selected':'')+'>'+label+'</option>').join('')+'</select>'+clear+
 '<span role="status">'+range+' '+key+'</span><label>Per page <select data-list-size="'+key+'">'+v.sizes.map(n=>'<option '+(v.size===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+nav+'</div>';
 return {top,rows:rows.slice(start,start+v.size),bottom:nav?'<div class="dir-controls dir-bottom"><span>'+range+' '+key+'</span>'+nav+'</div>':''};
}
function directoryAction(key,number){
 listViews[key].page=number;
 render();
 const bar=root.querySelector('[data-dir="'+key+'"]');
 if(bar){bar.focus({preventScroll:true});bar.scrollIntoView({block:'nearest'});}
}
root.addEventListener('change',e=>{
 const d=e.target.dataset,key=d.jump||d.listSize||d.listState;
 if(!isAdmin()||!listViews[key])return;
 const v=listViews[key];
 if(d.listSize){v.size=Number(e.target.value);try{localStorage.setItem('bumpy-per-page:'+data.user.id+':'+key,v.size);}catch{}}
 if(d.listState)v.state=e.target.value;
 directoryAction(key,d.jump?Number(e.target.value):1);
});
function directoryClick(el){
 const d=el.dataset;
 if(d.pg){directoryAction(d.list,Number(d.pg));return true;}
 if(d.listClear){
   const v=listViews[d.listClear];v.state='all';v.owner='';
   if(d.listClear==='customers')customerFilter='';else filter='';
   directoryAction(d.listClear,1);return true;
 }
 if(d.listOwner||el.hasAttribute('data-list-back')){
   const v=listViews.servers;
   v.owner=d.listOwner||'';v.state='all';filter='';
   page=v.owner?'servers':'customers';
   if(v.owner)spacingCustomer=v.owner;
   directoryAction(page,v.owner?1:listViews.customers.page);
   root.querySelector('[data-dir="'+page+'"]')?.scrollIntoView({block:'start'});
   return true;
 }
 return false;
}
function serverGroup(s,owner){
 if(owner?.billing?.access?.blocked||s.state==='billing_suspended')return 'suspended';
 if(owner?.service_paused||owner?.active===0||owner?.active===false)return 'paused';
 if(['blocked','retry'].includes(s.state))return 'attention';
 return s.active?'active':'paused';
}

// A single status drives the overview, filters and customer cards.
let serverStatusFilter='all';
function customerStatus(s,owner){
 const w=s.setup,st=w?.stage;
 if(s.state==='billing_suspended'||owner?.service_paused||owner?.active===0||owner?.active===false||s.paused_by_customer)return 'paused';
 if(s.checking)return 'pending';
 if(s.state==='blocked'&&(s.incident?.stage==='listing rejected'||['listing_unavailable','not_listed'].includes(s.command_issue_code)))return 'action';
 if(s.diagnostics?.kind==='channel'&&s.diagnostics.ready===false&&!st)return 'action';
 if(st==='account_attention')return w.own?'action':'pending';
 if(st==='add_bot')return w.bot?.urls?.join?'action':'pending';
 if(st==='approve'&&!w.waiting?.length&&!w.rejected&&w.manual)return 'pending';
 if(st==='rejoin'&&s.bot?.present&&s.bot?.invite)return 'pending';
 if(NEEDS_YOU.includes(st))return 'action';
 if(BUMPY_WORKING.includes(st)||s.state==='retry'||s.incident)return 'pending';
 if(!s.active&&s.managed_setup&&!s.accounts?.length)return 'action';
 if(s.state==='blocked')return 'action';
 return s.active?'running':'paused';
}
function customerAttention(){
 if(data.team_view)return '';
 const rows=data.servers.filter(s=>customerStatus(s,data.customers.find(c=>c.id===s.customer_id))==='action');
 if(!rows.length)return '';
 return '<aside class="cs-attention"><div><strong>Action required on '+rows.length+' setup'+(rows.length===1?'':'s')+'</strong><p>'+rows.slice(0,2).map(s=>esc(s.name)).join(' · ')+(rows.length>2?' and '+(rows.length-2)+' more':'')+'</p></div><button class="secondary small" data-page="servers" data-cs-target="action">Review setups →</button></aside>';
}
function customerServers(limit){
 const owners=new Map(data.customers.map(c=>[c.id,c])),status=s=>customerStatus(s,owners.get(s.customer_id));
 const q=limit?'':filter.trim().toLowerCase(),items=sortedRows('servers',data.servers.filter(s=>!q||[s.name,s.guild_id,s.channel_id,s.channel_name,s.discord_name,modeLabel(s)].join(' ').toLowerCase().includes(q)),s=>owners.get(s.customer_id)?.display_name||'');
 const counts={all:items.length,running:0,action:0,pending:0,paused:0};
 for(const s of items)counts[status(s)]++;
 const rows=limit?items.slice(0,limit):items.filter(s=>serverStatusFilter==='all'||status(s)===serverStatusFilter);
 const states=Object.entries({all:'All',action:'Action required',running:'Running',pending:'Pending',paused:'Paused'});
 const mobileFilter='<select aria-label="Filter servers by status" id="cs-mobile-filter">'+states.map(([k,label])=>'<option value="'+k+'" '+(serverStatusFilter===k?'selected':'')+'>'+label+' ('+counts[k]+')</option>').join('')+'</select>';
 const filters=states.map(([k,label])=>'<button type="button" data-cs-filter="'+k+'" aria-pressed="'+(serverStatusFilter===k)+'">'+label+' <span>'+counts[k]+'</span></button>').join('');
 const tools=limit?'<div class="cs-tools"><h2>Your servers</h2>'+sortControl('servers')+'</div>':
 slotCards()+(data.servers.length?spacingDisclosure()+
 '<div class="cs-tools"><input type="search" class="search" id="search" placeholder="Search by server, channel or bot" aria-label="Search servers" value="'+esc(filter)+'">'+sortControl('servers')+'<button class="secondary small" aria-label="Refresh Discord details" data-action="refresh-details" '+(data.metadata_job?.running?'disabled':'')+'>'+(data.metadata_job?.running?'Refreshing…':'↻ Refresh<span> Discord details</span>')+'</button></div><div class="cs-filters" role="group" aria-label="Filter by status">'+filters+'</div>'+mobileFilter:'');
 const empty=!data.servers.length?'<section class="panel empty"><strong>No servers yet</strong>'+(data.user.free_slots?'<a class="button primary" href="/purchase?setup=1">Set up your first server</a>':'<button class="secondary" data-page="overview">See your next steps</button>')+'</section>':'';
 const list=rows.length?'<div class="cs-grid">'+rows.map(s=>simpleCard(s,status(s))).join('')+'</div>':data.servers.length?'<div class="empty"><strong>No matching setups</strong><button class="text-button" data-cs-filter="all" data-clear-search>Show all servers</button></div>':'';
 return '<div class="customer-servers">'+tools+list+empty+'</div>';
}
function customerCard(s,status,pending,usable,channel,group,avatars,toggle,span,next){
 const w=s.setup,bill=s.state==='billing_suspended',paused=status==='paused',running=status==='running',custom=s.bumper_mode==='custom';
 const label=bill?'Billing hold':paused?'Paused':status==='action'?'Action required':running?'Running':s.checking?'Checking':w?.stage==='restocking'?'Restocking':s.state==='retry'?(s.incident?'Support alerted':'Recovering'):w?.stage==='account_attention'&&!w.own||w?.bot?.reason==='repair'?'Support needed':'In progress';
 const ready=(running||status==='action'&&s.active)&&next,when=paused?'Paused':ready?untilText(next):running?'Scheduling':status==='action'?'Needs setup':'Pending';
 const name=s.accounts.find(a=>a.id===s.next_account_id);
 const state='<span class="cs-state cs-'+status+'">'+label+'</span>';
 const copy=s.guild_id?'<button type="button" class="cs-copy" data-copy="'+esc(s.guild_id)+'" title="Copy server ID · '+esc(s.guild_id)+'" aria-label="Copy server ID for '+esc(s.name)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2"/></svg></button>':'';
 const head='<header class="sc-head">'+identityImage(s.icon_url,s.name)+'<div class="grow"><div class="cs-title"><h3 title="'+esc(s.name)+'">'+esc(s.name)+'</h3>'+copy+'</div><div class="cs-meta"><span title="'+esc(channel)+'">'+esc(channel)+'</span><span>'+esc(modeLabel(s))+'</span></div></div>'+state+'</header>';
 const progress=ready&&Number.isFinite(span)?span:0;
 const clock='<div class="cs-clock" aria-hidden="true"><svg viewBox="0 0 44 44" fill="none" stroke-width="3"><circle cx="22" cy="22" r="20" stroke="currentColor"/>'+(progress?'<circle cx="22" cy="22" r="20" pathLength="100" stroke-dasharray="'+progress+' 100" stroke="currentColor" stroke-linecap="round" transform="rotate(-90 22 22)"/>':'')+'</svg>'+ico(paused?'clock':status==='action'?'pulse':'zap')+'</div>';
 const noun=custom?'command':'bump';
 const stats='<div class="cs-schedule">'+clock+'<div class="cs-upcoming"><small>'+(running&&s.manual_pending?'Queued '+noun:'Next '+noun)+'</small><strong title="'+(ready?esc(date(next)):'')+'">'+when+'</strong></div><div class="cs-previous"><small>Last '+noun+'</small><strong title="'+esc(date(s.last_success))+'">'+(s.last_success?ago(s.last_success):custom?'Not sent yet':'None confirmed')+'</strong></div></div>';
 const control='<div><span>Auto bump</span>'+toggle+'</div>';
 const options=cycleToggle(s,pending)+timingToggles(s,pending);
 const detail=detailed()?'<div class="cs-switches">'+control+options+'</div>':
  '<details class="cs-options" data-section="timing-'+esc(s.id)+'"><summary>'+ico('gear')+' Timing &amp; rotation <span aria-hidden="true">'+ico('chevron')+'</span></summary><div class="cs-switches">'+options+'</div>'+group+'</details>';
 const notice=bill?'<div class="cs-hint">Check your billing status to restore service. <button class="text-button" data-page="billing">View billing →</button></div>':paused?'':s._wizard||((s.checking||s.state==='blocked'||status==='action')?checkSummary(s):'');
 const info=paused||bill||w?.stage==='listing'?'':s.state==='blocked'&&s.incident?.stage==='listing rejected'?'<p class="cs-hint">Check your server listing on DISBOARD. Once the listing is available, run Health again.</p>':s.active&&s.state==='retry'&&status!=='action'&&!s.checking&&!notice?'<p class="cs-hint">'+(s.incident?'We alerted support after repeated attempts. ':'')+'Bumpy will retry automatically. No action needed.</p>':!notice&&s.detail&&!running?'<p class="cs-hint">'+esc(s.detail)+'</p>':'';
 const nextName=running&&name?name.display_name||name.username||name.label:'';
 const accounts='<div class="cs-people">'+(s.accounts.length?'<div class="linked-avatars">'+(running?avatars:avatars.replaceAll('next-bump','').replaceAll('Next to bump','Account'))+'</div>':'')+
 '<div class="cs-ready"><strong title="'+esc(nextName||'Accounts')+'">'+esc(nextName||'Accounts')+'</strong><small>'+(nextName?'<span class="cs-role">'+(s.state==='awaiting_confirmation'?'Bumping now':'Up next')+'</span>':'')+(s.accounts.length?'<span class="cs-count">'+usable+'/'+s.accounts.length+' ready</span>':'None assigned')+'</small></div>'+(detailed()?group:'<div class="cs-auto">'+control+'</div>')+'</div>';
 return '<article data-card="'+esc(s.id)+'" class="server-card sc cs-card cs-card-'+status+'">'+head+stats+notice+info+proDetails(s)+accounts+detail+'<footer class="sc-foot">'+serverActions(s,pending,true)+'</footer></article>';
}
function serverTable(limit){
 if(!isAdmin()&&!data.team_view)return customerServers(limit);
 const adminList=isAdmin()&&!limit,view=listViews.servers,owners=new Map(data.customers.map(c=>[c.id,c]));
 if(adminList&&view.owner&&!owners.has(view.owner))view.owner='';
 const query=filter.trim().toLowerCase();
 let servers=sortedRows('servers',data.servers.filter(s=>{
   const c=owners.get(s.customer_id);
   if(adminList&&((view.owner&&view.owner!==s.customer_id)||(view.state!=='all'&&view.state!==serverGroup(s,c))))return false;
   return !query||[s.id,s.name,s.guild_id,s.discord_name,s.channel_id,c?.display_name,c?.username,c?.discord_id].join(' ').toLowerCase().includes(query);
 }),x=>owners.get(x.customer_id)?.display_name||'Service');
 const result=adminList?directoryPage('servers',servers,query):null;
 if(result)servers=result.rows;
 if(limit)servers=servers.slice(0,limit);
 return (!limit&&!data.team_view?slotCards()+spacingPanel():'')+'<div class="server-toolbar"><h2>'+(data.team_view?esc(data.team_view.owner_name)+'’s servers':limit?'Your servers':'Servers')+' <span class="muted">/ '+data.servers.length+'</span></h2><div class="actions">'+(!limit?'<input class="search" id="search" placeholder="Search servers…" aria-label="Search servers" value="'+esc(filter)+'">'+sortControl('servers'):sortControl('servers'))+'<button class="secondary small" data-action="refresh-details" '+(data.metadata_job?.running?'disabled':'')+'>'+(data.metadata_job?.running?'Refreshing details…':'↻ Get Discord details')+'</button>'+(isAdmin()?'<button class="primary small" data-action="new-server">+ Add server</button>':'')+'</div></div>'+
 (result?.top||'')+'<div class="server-cards">'+(servers.length?servers.map(s=>{if(data.team_view)return '<article class="server-card"><header>'+identityImage(s.icon_url,s.name)+'<div class="grow"><h3>'+esc(s.name)+'</h3><small>'+esc(s.channel_name?'#'+s.channel_name:'Shared server')+'</small></div>'+badge(s.state)+'</header><div class="bump-times"><div><small>Last bump</small><strong>'+ago(s.last_success)+'</strong></div><div><small>Next bump</small><strong>'+(s.active&&s.projected_due?date(s.projected_due):s.active?'Pending':'Paused')+'</strong></div></div></article>';
 if(!detailed())return simpleCard(s);
 const pending=s.lease_until>Date.now()||s.checking, usable=s.healthy_accounts??s.accounts.filter(a=>a.status==='ready').length;
 return '<article class="server-card"><header>'+identityImage(s.icon_url,s.name)+'<div class="grow"><h3>'+esc(s.name)+'</h3><small>'+esc(s.channel_name?'#'+s.channel_name:s.channel_id?(detailed()?'Channel '+s.channel_id:'Bump channel set'):'No bump channel yet')+'</small></div>'+badge(cardState(s))+'</header>'+
 (detailed()?'<div class="server-identifiers"><span>Server ID: '+esc(s.guild_id)+'</span><button class="text-button" data-copy="'+esc(s.guild_id)+'" aria-label="Copy server ID for '+esc(s.name)+'">Copy</button></div>':'')+
 (isAdmin()?'<p class="owner-line">'+esc(customerName(s.customer_id))+'</p>':isAdvanced()?'<p class="owner-line">'+(s.managed_setup?'Set up by you':'Managed by admin')+'</p>':'')+
 '<div class="bump-times"><div><small>'+(s.bumper_mode==='custom'?'Last command sent':'Last confirmed bump')+'</small><strong title="'+esc(date(s.last_success))+'">'+ago(s.last_success)+'</strong></div><div><small>Next bump · estimate</small><strong>'+(data.customers.find(c=>c.id===s.customer_id)?.service_paused?'Service paused':s.active?(s.projected_due?date(s.projected_due):'Waiting for a fix'):'Paused')+'</strong></div></div>'+
 '<p class="mode-note">'+(s.bumper_mode==='custom'?esc(modeLabel(s))+' · /'+esc(s.command_name)+' · send tracking':esc(modeLabel(s))+' · confirmed bumps')+'</p>'+
 (pending?'<p class="bump-motion"><span>🚀</span> '+(s.bumper_mode==='custom'?'Sending command…':'Checking for bump confirmation…')+'</p>':s.last_success&&Date.now()-s.last_success<60000?'<p class="bump-success">✓ '+(s.bumper_mode==='custom'?'Command sent':'Bump confirmed')+' · '+ago(s.last_success)+'</p>':'')+
 (s._wizard=setupWizard(s))+serverTimingBadge(s)+(detailed()||(!s._wizard&&(s.checking||!s.active))?checkSummary(s):'')+(s.incident?'<p class="server-notice">Unresolved issue · '+s.incident.failures+' unsuccessful attempts. Last stage: '+esc(s.incident.stage)+'.</p>':'')+proDetails(s)+(s.detail&&!s._wizard?'<p class="'+(['blocked','retry','billing_suspended'].includes(s.state)?'server-notice':'server-info')+'">'+esc(s.detail)+'</p>':'')+
 '<div class="quick-settings"><div><span>Bumping</span><button class="toggle" role="switch" aria-checked="'+Boolean(s.active)+'" aria-label="Bumping for '+esc(s.name)+'" data-action="toggle-server" data-field="active" data-id="'+s.id+'" '+(pending||(!s.active&&!s.can_activate)?'disabled':'')+'><span></span></button></div>'+(detailed()?cycleToggle(s,pending):'')+'</div>'+
 (detailed()?timingToggles(s,pending):'')+
 '<footer><div class="linked-avatars">'+s.accounts.map(a=>'<span title="'+esc(a.id===s.next_account_id?(s.state==='awaiting_confirmation'?'Bumping now':'Next to bump'):(a.display_name||a.username||a.label))+'" class="account-indicator '+(a.id===s.next_account_id?'next-bump':'')+'">'+identityImage(a.avatar_url,a.username||a.label,'account-avatar')+'</span>').join('')+'<small>'+usable+'/'+s.accounts.length+' accounts available'+(s.next_account_id?'<br>Next: '+esc(s.accounts.find(a=>a.id===s.next_account_id)?.display_name||s.accounts.find(a=>a.id===s.next_account_id)?.label||'selected account'):'')+'</small></div>'+(detailed()?settingsButton(s):'')+'</footer>'+serverActions(s,pending)+'</article>';
 }).join('')+(filter?'':freeSlotCards()):freeSlotCards()||'<div class="empty"><strong>No servers found</strong>'+((filter||adminList&&data.servers.length)?'Try another search or clear filters.':isAdmin()?'Add a server to get started.':'Set up your first server to get started.')+'</div>')+'</div>'+(result?.bottom||'');
}
// Setup wizard shown on a server card while accounts join, permissions are fixed, or the setup moves.
// Adding Bumpy's own bot lets it set roles and channel permissions for the bump accounts.
function botOffer(s,why){if(isAdmin()||!s.bot?.add_url)return s.bot?.present&&s.bot.problem&&!isAdmin()?'<p class="help">'+esc(s.bot.problem)+'</p>':'';const again=s.bot.present&&s.bot.problem;return (again?'<p class="help">'+esc(s.bot.problem)+'</p>':'<p><strong>Easiest:</strong> '+why+'</p>')+'<div class="actions"><a class="primary small" href="'+esc(s.bot.add_url)+'" target="_blank" rel="noopener noreferrer">'+(again?'Add Bumpy bot again':'Add Bumpy bot')+' ↗</a></div><p class="help">Discord asks for Administrator so Bumpy can open private channels too. Bumpy’s bot only manages its own role, access to your bump channel, and one invite link. It never bumps or posts.</p>';}
// "Apply to join" servers: the owner approves Bumpy's join applications; setup then continues by itself.
function approveStep(s,w){
 const list=w.waiting||[],n=list.length;
 const who=list.map(a=>'<span class="approve-acct">'+(a.avatar?'<img src="'+esc(a.avatar)+'" alt="" width="20" height="20">':'')+esc(a.name)+'</span>').join('');
 let html='<div class="approve-step">';
 if(n)html+='<p><strong>Your server approves new members by hand.</strong> Bumpy sent a join application for '+(n===1?'its bump account':'its '+n+' bump accounts')+'. Approve '+(n===1?'it':'them')+' and setup finishes by itself.</p><ol class="approve-how"><li>In Discord, open your server → <b>Server Settings</b> → <b>Members</b> → <b>Join Requests</b>.</li><li>Approve '+who+'</li></ol><p class="help">Prefer not to? Turn off “Apply to join” in your server settings instead. '+(w.expired?'Bumpy stopped checking by itself after 24 hours, so press the button below once you’ve approved them.':'Bumpy notices the approval by itself within a minute or two.')+'</p>';
 if(w.rejected)html+='<p class="help approve-warn">'+(w.rejected===1?'One join application was':w.rejected+' join applications were')+' rejected. Approve '+(w.rejected===1?'it':'them')+' in Join Requests, or message us on Discord.</p>';
 if(w.manual)html+='<p class="help">Setup needs help with '+(w.manual===1?'one join application':w.manual+' join applications')+'. Contact support for help.</p>';
 if(n||w.rejected)html+='<div class="actions"><button class="primary small" data-action="joins-approved" data-id="'+s.id+'">I’ve approved them</button></div>';
 return html+'</div>';
}
function setupWizard(s){
 const w=s.setup;if(!w)return s.managed_setup&&!s.accounts.length&&!isAdmin()?'<div class="diagnostic-result setup-wizard"><strong>Setting up</strong><p>This server uses your own Discord accounts. Add them and Bumpy does the rest: it finds the bump channel and checks everything.</p><div class="actions"><button class="primary small" data-action="own-accounts" data-id="'+s.id+'">Add your accounts</button></div></div>':'';
 // Joins usually land within a second of each other: show them one by one before moving on.
 const jc=joinCount(s,w),jn=jc?Math.min(jc.shown,w.joined):w.joined,stage=jc&&!['joining','approve'].includes(w.stage)&&(jn<w.total||jc.hold>Date.now())?'joining':w.stage;
 const at={restocking:0,invite:0,joining:0,choose:0,add_bot:0,approve:0,rejoin:0,detecting:1,channel_found:1,channel:1,bot_missing:1,permissions:1,command:1,checking:2,listing:2}[stage]??0;
 const steps=['1 · Accounts join','2 · Channel & permissions','3 · Start bumping'].map((x,i)=>'<span>'+(i===at?'<strong>'+x+'</strong>':i<at?'✓ '+x:x)+'</span>').join('');
 const names=list=>list.map(a=>'<strong>'+esc(a.name)+'</strong>').join(', ');
 const where=w.move?'your new server '+esc(w.move.name):'this server';
 let body='';
 const swap=w.replaced&&(['invite','joining','checking','detecting'].includes(stage)||['invite','choose','add_bot'].includes(w.stage))?'<p class="replace-note">🔁 Bump account <strong>'+esc(w.replaced.old)+'</strong> was replaced because '+esc(w.replaced.why)+'. Bumpy swapped in <strong>'+esc(w.replaced.new)+'</strong>'+(w.stage==='invite'?'. It needs an invite link to join your server (see below).':['choose','add_bot'].includes(w.stage)?'. Follow the setup status below.':stage==='joining'?(w.via==='bot'?', which Bumpy’s bot is adding to your server now. Nothing for you to do.':', which Bumpy’s bot is adding to your server. Nothing for you to do.'):'. Nothing for you to do.')+'</p>':'';
 if(['account_attention','restocking'].includes(w.stage))body=setupNotice(s,w);
 else if(['choose','add_bot'].includes(w.stage))body=joinStep(s,w);
 else if(w.stage==='invite')body='<p>'+(w.expired?'The invite link we have for '+where+' stopped working (it expired or was deleted), so Bumpy’s bot can’t add the bump accounts. Add a new one, ideally one that never expires.':'We need an invite link to '+where+' so Bumpy’s bot can add the bump accounts. Use an invite that doesn’t expire, if you can.')+'</p><div class="actions"><button class="primary small" data-action="setup-invite" data-id="'+s.id+'">Add invite link</button></div>'+joinOffer(s,w);
 else if(stage==='joining')body='<div class="join-progress" role="progressbar" aria-valuemin="0" aria-valuemax="'+w.total+'" aria-valuenow="'+jn+'"><span data-from="'+Math.round(100*Math.max(0,jn-1)/Math.max(1,w.total))+'" data-width="'+Math.round(100*jn/Math.max(1,w.total))+'"></span></div><p>'+(jn>=w.total&&w.total?'<strong>✓ All '+w.total+' accounts joined.</strong> Next: finding your bump channel.':'<span class="dots">The bump accounts are joining '+where+'</span> <strong>'+jn+' of '+w.total+'</strong> joined. '+(w.via==='bot'?'Bumpy’s bot is adding them now; this usually takes under a minute.':'Bumpy is preparing the accounts. You can return here to check progress.'))+(w.move?' Bumping continues on your current server until then.':'')+'</p>'+(jn>=w.total?'':joinOffer(s,w))+(w.move?'<div class="actions"><button class="secondary small" data-action="move-cancel" data-id="'+s.id+'">Cancel move</button></div>':'');
 else if(stage==='approve')body=approveStep(s,w);
 else if(w.stage==='rejoin')body='<p>'+((w.removed||[]).length===1?'This account is':'These accounts are')+' no longer in your server: '+names(w.removed||[])+'. They may have been kicked, banned, or removed by a bot or a server clean-up.</p><p>'+(s.bot?.present&&s.bot.invite?'Bumpy is inviting '+((w.removed||[]).length===1?'it':'them')+' back on its own with its own invite. Bumping resumes automatically afterwards. Nothing for you to do.':'Send us an invite link and Bumpy’s bot will add '+((w.removed||[]).length===1?'it':'them')+' back. Bumping resumes automatically afterwards.')+'</p>'+(s.bot?.present?'':botOffer(s,'add the Bumpy bot, and next time Bumpy invites removed accounts back without asking you.'))+(s.bot?.present&&s.bot.invite?'':'<div class="actions"><button class="primary small" data-action="setup-rejoin" data-id="'+s.id+'">Invite accounts back</button></div>');
 else if(w.stage==='bot_missing')body=(w.bot==='custom'?'<p>'+esc(w.bot_name||'The bump bot')+' isn’t in this server yet, so there is nothing to bump with. Add '+esc(w.bot_name||'it')+' to your server (you need to be a server admin), then check again.</p><div class="actions">'+(w.bot_url?'<a class="primary small" href="'+esc(w.bot_url)+'" target="_blank" rel="noopener noreferrer">Add '+esc(w.bot_name||'the bot')+' ↗</a>':''):'<p>DISBOARD isn’t in this server yet, so there is nothing to bump. Add DISBOARD to your server (you need to be a server admin), then check again.</p><div class="actions"><a class="primary small" href="https://disboard.org/dashboard/servers" target="_blank" rel="noopener noreferrer">Add DISBOARD ↗</a>')+'<button class="secondary small" data-action="run-diagnostics" data-resume="true" data-id="'+s.id+'">Check again</button></div><p class="help">Bumpy also checks again on its own every few hours.</p>';
 else if(['detecting','channel_found','channel'].includes(w.stage))body=channelStep(s,w);
 else if(w.stage==='permissions')body='<p>These accounts can’t use your bump channel yet: '+names(w.problems||w.accounts)+'.</p>'+botOffer(s,'add the Bumpy bot to your server and it gives these accounts access for you. Bumping starts on its own afterwards.')+(s.bot?.add_url?'<p class="help">Or do it yourself:</p>':'')+'<p>In your bump channel, allow them: <strong>'+(w.needed||[]).map(esc).join(', ')+'</strong>.</p>'+
  '<details><summary>How to do it</summary><ul class="help">'+
  '<li><strong>Public channel:</strong> make sure @everyone, or a role these accounts have, isn’t denied those permissions on the channel or its category.</li>'+
  '<li><strong>Private channel:</strong> Edit Channel → Permissions → Add members or roles → pick each account above → allow the permissions → Save.</li>'+
  '<li><strong>Server with a verification step:</strong> give the accounts your verified or member role (or finish the verification for them), then check again.</li>'+
  '<li><strong>Command access:</strong> Server Settings → Integrations → DISBOARD → make sure /bump is allowed in that channel.</li></ul></details>'+
  '<div class="actions"><button class="primary small" data-action="run-diagnostics" data-resume="true" data-id="'+s.id+'">Check again</button><button class="secondary small" data-action="change-channel" data-id="'+s.id+'">Use a different channel</button></div>';
 else if(w.stage==='listing')body=(w.issue==='not_listed'?'<p>This server isn’t on DISBOARD yet, so there is nothing to bump. Add it on DISBOARD (you need to be a server admin).</p><div class="actions"><a class="primary small" href="https://disboard.org/dashboard/servers" target="_blank" rel="noopener noreferrer">Add it on DISBOARD ↗</a>':'<p>DISBOARD says this server can’t be bumped. Check your listing on DISBOARD, or ask DISBOARD support why.</p><div class="actions"><a class="primary small" href="https://disboard.org/server/'+encodeURIComponent(s.guild_id)+'" target="_blank" rel="noopener noreferrer">Open listing ↗</a>')+'<button class="secondary small" data-action="run-diagnostics" data-resume="true" data-id="'+s.id+'">Check again</button></div><p class="help">Bumpy also checks again on its own every few hours and starts bumping once it works.</p>';
 else if(w.stage==='command')body='<p>Discord refused the /bump command for the bump accounts. Your server limits who can use DISBOARD’s commands.</p><p>In <strong>Server Settings → Integrations → DISBOARD</strong>, allow the accounts’ role and your bump channel for /bump.</p><div class="actions"><button class="primary small" data-action="run-diagnostics" data-resume="true" data-id="'+s.id+'">Check again</button></div><p class="help">Bumpy also checks again on its own every few hours.</p>';
 else if(w.stage==='checking')body='<p><span class="spinner" aria-hidden="true"></span>'+(w.by_bot?'Bumpy’s bot is giving the bump accounts access to your bump channel, then checking everything. Nothing for you to do.':'Checking that the accounts can use the bump channel and the bot…')+'</p>';
 if(isAdmin()&&['add_bot','joining','invite'].includes(stage))body+='<div class="actions"><button class="secondary small" data-action="resume-join" data-id="'+esc(s.id)+'">Retry bot</button><button class="secondary small" data-action="repair-join" data-id="'+esc(s.id)+'">Manual repair</button></div>';
 const yours=!isAdmin()?customerStatus(s)==='action':(stage==='add_bot'&&w.bot?.reason!=='repair')||stage==='account_attention'||['invite','approve','channel','channel_found','bot_missing','permissions','listing','command'].includes(stage)||(stage==='rejoin'&&!(s.bot?.present&&s.bot.invite));
 return '<div class="diagnostic-result setup-wizard"><strong>'+(w.move?'Moving to '+esc(w.move.name):yours?(stage==='permissions'?'Allow channel access':stage==='command'?'Check command permissions':stage==='bot_missing'?'Add the listing bot':stage==='listing'?'Check your listing':'Action required'):swap?'Replacing a bump account':s.last_success?'Getting back to bumping':'Setting up')+'</strong><div class="setup-steps">'+steps+'</div>'+swap+body+'</div>';
}
function proDetails(server){if(server.bumper_mode!=='disboard_pro')return '';const p=server.pro_status||{},o=p.options||{};return '<details class="pro-status" data-section="pro-'+server.id+'"><summary>Pro timing & allowance · '+(p.remaining>=0?p.remaining+' / 12 left':'checking allowance')+'</summary><strong>'+esc(p.title||'DISBOARD Pro')+'</strong><p>'+esc(p.detail||'')+'</p><div class="pro-count"><strong>'+(p.remaining>=0?p.remaining+' / 12':'Unknown')+'</strong><span>accelerated uses remaining · last observed '+(p.observed_at?ago(p.observed_at):'never')+'</span></div><p class="help">Bumpy reserved '+(p.spent||0)+' / '+(o.budget??12)+' uses in the last 24 hours. Reserve: '+(o.reserve||0)+'. Normal bumps consume none. Other members share this allowance; uses return individually over 24 hours.</p><p class="help">'+esc(p.sync_error||(p.sync_at?'Discord checked '+ago(p.sync_at)+'. Bumps by other members update your schedule automatically.':'Connecting to Discord to check recent bumps.'))+'</p><p class="help">Normal available: '+(p.normal_at?date(p.normal_at):'Check on next attempt')+'</p><div class="actions"><button class="secondary" data-action="pro-settings" data-id="'+server.id+'">Pro bump settings</button><button class="secondary" data-action="pro-normal" data-id="'+server.id+'">Bump normally</button><button class="secondary" data-action="pro-accelerated" data-id="'+server.id+'">Use 1 accelerated bump</button></div></details>';}

function cycleToggle(s,pending){return '<div><span>Cycle accounts</span><button class="toggle" role="switch" aria-checked="'+Boolean(s.cycling)+'" aria-label="Cycle accounts for '+esc(s.name)+'" data-action="toggle-server" data-field="cycling" data-id="'+s.id+'" '+(pending||s.accounts.length<2?'disabled':'')+'><span></span></button></div>';}
function settingsButton(s){return '<button class="secondary small" data-action="'+(s.managed_setup?'advanced-manage':'edit-server')+'" data-id="'+s.id+'">'+(s.managed_setup?'Setup & settings':'Accounts & settings')+'</button>';}
function extraButtons(s){return [(hasAdminAccess()||s.managed_setup)?'<button class="secondary small" data-action="setup-details" data-id="'+s.id+'">Edit setup details</button>':'','<button class="secondary small" data-action="server-timing" data-id="'+s.id+'">Timing & group</button>',s.bumper_mode==='custom'?'<button class="secondary small" data-action="custom-plan" data-id="'+s.id+'">Change command interval</button>':'',!s.setup?.move?'<button class="secondary small" data-action="move-server" data-id="'+s.id+'">Move to another server</button>':''].filter(Boolean);}
function serverSettings(s){editor('Settings · '+s.name,settingsFields(s),async()=>({}),'Done');dialog.dataset.settings=s.id;}
function refreshSettings(){const id=dialog.dataset.settings;if(!id||!dialog.open)return;const s=data.servers.find(v=>v.id===id);if(s)document.querySelector('#fields').innerHTML=settingsFields(s);else dialog.close();}
function serverActions(s,pending=false,customer=false){
 const stuck=s.state==='blocked'||s.state==='billing_suspended';
 const busy=s.checking||s.lease_until>Date.now(),next=s.manual_available>Date.now(),reason=s.checking?'Checking accounts. Open Health check to follow progress.':s.lease_until>Date.now()?'Waiting for the current bump result.':!s.can_activate?'Setup needs a check. Open Health check to see what to fix.':!s.active?'Bumping is paused. Turn Bumping on, or open Health check to resume.':s.manual_pending?'Your bump request is queued. Cooldowns and spacing still apply.':next?(s.bumper_mode==='custom'?'Manual command available at '+date(s.manual_available)+'.':'Next eligible attempt: '+date(s.manual_available)+'. You can queue a request now.'):(s.bumper_mode==='custom'?'Bump now sends immediately and restarts your interval after sending. The listing bot may still apply its own cooldown.':'Ready for an eligible bump request.');
 const bumpDisabled=busy||s.manual_pending||(s.bumper_mode==='custom'&&next&&!hasAdminAccess());
 if(customer||!detailed()){
  const bump=stuck||!s.active?'':'<button class="primary small" data-action="manual-bump" data-id="'+s.id+'" '+(bumpDisabled?'disabled':'')+' title="'+esc(reason)+'">'+ico('zap')+(s.manual_pending?'Bump queued':next?(s.bumper_mode==='custom'?'Please wait':'Queue bump'):'Bump now')+'</button>';
  const more=[s.bot?.add_url?'<a class="secondary small" href="'+esc(s.bot.add_url)+'" target="_blank" rel="noopener noreferrer">Add Bumpy bot ↗</a>':'',settingsButton(s),'<button class="secondary small" data-action="change-channel" data-id="'+s.id+'" '+(busy?'disabled':'')+'>Change channel</button>',s.bumper_mode!=='custom'&&!(stuck&&s.bumper_mode!=='disboard_pro')?'<button class="secondary small" data-action="change-plan" data-id="'+s.id+'" '+(busy?'disabled':'')+'>'+(s.bumper_mode==='disboard_pro'?'Use Standard':'Upgrade to Pro')+'</button>':'',...extraButtons(s),hasAdminAccess()?'<button class="secondary small" data-action="admin-server" data-id="'+s.id+'">Admin settings</button>':'',s.bumper_mode!=='custom'&&/^\d{15,22}$/.test(s.guild_id)?'<a class="secondary small" href="https://disboard.org/server/'+encodeURIComponent(s.guild_id)+'" target="_blank" rel="noopener noreferrer">View on DISBOARD ↗</a>':''].filter(Boolean);
  return '<div class="server-actions"><button class="secondary small" data-action="diagnostics" data-id="'+s.id+'">'+ico('pulse')+(s.checking?'Checking…':customer?'Health check':'Health')+'</button><button class="secondary small" data-action="server-settings" data-id="'+s.id+'">'+ico('gear')+'Settings</button>'+bump+'</div>'+(s._wizard||stuck||!bumpDisabled||customer&&s.manual_pending?'':'<p class="help server-action-help">'+esc(reason)+'</p>');
 }
 const menu=['<button data-action="change-channel" data-id="'+s.id+'" '+(busy?'disabled':'')+'>Change channel</button>',s.bumper_mode!=='custom'&&!(stuck&&s.bumper_mode!=='disboard_pro')?'<button data-action="change-plan" data-id="'+s.id+'" '+(busy?'disabled':'')+'>'+(s.bumper_mode==='disboard_pro'?'Use Standard':'Upgrade to Pro')+'</button>':'',...extraButtons(s).map(b=>b.replace('class="secondary small" ','')),hasAdminAccess()?'<button data-action="admin-server" data-id="'+s.id+'">Admin settings</button>':'',s.bumper_mode!=='custom'&&/^\d{15,22}$/.test(s.guild_id)?'<a href="https://disboard.org/server/'+encodeURIComponent(s.guild_id)+'" target="_blank" rel="noopener noreferrer">View on DISBOARD ↗</a>':''].filter(Boolean);
 return '<div class="server-actions"><button class="secondary small" data-action="diagnostics" data-id="'+s.id+'">'+ico('pulse')+(s.checking?'View check progress':'Health check')+'</button>'+(stuck?'':'<button class="primary small" data-action="manual-bump" data-id="'+s.id+'" '+(busy||s.manual_pending||(s.bumper_mode==='custom'&&next&&!hasAdminAccess())?'disabled':'')+' title="'+esc(reason)+'">'+ico('zap')+(s.manual_pending?'Bump queued':next?(s.bumper_mode==='custom'?'Please wait':'Queue bump'):'Bump now')+'</button>')+'<details class="more-menu"><summary class="secondary small">More<span aria-hidden="true">▾</span></summary><div class="more-pop" role="menu">'+menu.join('')+'</div></details></div>'+(s._wizard?'':'<p class="help server-action-help">'+esc(reason)+'</p>');
}
// Health check window: a verdict, a checklist that fills in live, the last bump (with DISBOARD's own reply),
// recent activity and one main button. Extra facts come from /api/servers/:id/health when the window opens.
const healthData={};
const HEALTH_STAGES=['login','server','rules','channel','command'];
function healthStage(code){return ({invalid:0,verification_required:0,held:0,duplicate_account:0,not_in_server:1,rules:2,channel_missing:3,permissions:3,no_access:3,bot_missing:4,command_missing:4,command_arguments:4,ready:5})[code]??-1;}
async function loadHealth(id){try{healthData[id]=await api('/api/servers/'+id+'/health');if(dialog.open&&dialog.dataset.diagnostics===id){const s=data.servers.find(x=>x.id===id);if(s)document.querySelector('#fields').innerHTML=diagnosticFields(s);}}catch{}}
function healthFix(s,k,failed,detailOf,channel){
 const each=failed.length>1&&new Set(failed.map(detailOf)).size>1?'<ul class="health-accounts">'+failed.map(x=>'<li><strong>'+esc(x.label)+'</strong> · '+esc(detailOf(x))+'</li>').join('')+'</ul>':'<p>'+failed.map(x=>'<strong>'+esc(x.label)+'</strong>').join(', ')+': '+esc(detailOf(failed[0]))+'</p>';
 const names=failed.map(x=>'<strong>'+esc(x.label)+'</strong>').join(', ');
 if(k===0)return '<p>'+names+' can’t log in to Discord. '+(hasAdminAccess()?'Replace '+(failed.length===1?'it':'them')+' under “Each account” below.':'Our team repairs or replaces bump accounts. Contact support if this stays.')+'</p>';
 if(k===1)return '<p>Removed from your server: '+names+'. They may have been kicked, banned, or removed by a bot.</p><div class="actions"><button type="button" class="primary small" data-action="setup-rejoin" data-id="'+s.id+'">Invite accounts back</button></div>';
 if(k===2)return each+'<p class="help">Bumpy accepts simple rules screens and onboarding questions automatically. Screens that need a written answer or staff approval need a person.</p>';
 if(k===3)return each+'<details><summary>How to fix channel permissions</summary><ul class="help"><li>Edit Channel → Permissions → add these accounts or their role → allow <strong>View Channel, Send Messages, Read Message History, Use Application Commands</strong>.</li><li>Check the channel’s category too: a deny there also applies.</li><li>Server with a verification role? Give it to the accounts.</li></ul></details><div class="actions"><button type="button" class="secondary small" data-action="change-channel" data-id="'+s.id+'">Use a different channel</button></div>';
 return each+'<p class="help">Server Settings → Integrations → '+(s.bumper_mode==='custom'?'your bot':'DISBOARD')+' → allow the command for these accounts’ role and in '+esc(channel)+'.</p>';
}
function diagnosticFields(s){
 const r=s.diagnostics,h=healthData[s.id]||{},checking=s.checking;
 // Each account's current status is the latest truth (checks and bump attempts both update it).
 const current=(s.accounts||[]).map(a=>({id:a.id,label:a.username||a.label,detail:a.detail||'',code:a.status==='ready'?'ready':/^This account is no longer in the server/.test(a.detail||'')?'not_in_server':a.issue_code&&a.issue_code!=='ready'?a.issue_code:a.status}));
 const list=checking?(r?.live||[]):current,total=checking?(r?.total||current.length):current.length;
 const channel=s.channel_name?'#'+s.channel_name:'the bump channel';
 const cooldown=!hasAdminAccess()&&s.diagnostics_available>Date.now(),blocked=checking||cooldown;
 const detailOf=a=>a?.detail||'';
 const titles=['Accounts can log in','Accounts are in your server','Rules screen and onboarding done','Accounts can use '+channel,(s.bumper_mode==='custom'?'Your bot’s /'+s.command_name:'DISBOARD’s /bump')+' is available'];
 const rows=HEALTH_STAGES.map((key,k)=>{
  const failed=list.filter(a=>healthStage(a.code)===k),passed=list.filter(a=>healthStage(a.code)>k);
  const state=failed.length?'fail':list.length&&passed.length===total?'ok':checking?'pending':'unknown';
  const note=state==='ok'?'<small>'+passed.length+' of '+total+' accounts</small>':state==='pending'?'<small>Checking…</small>':state==='unknown'&&r&&!checking?'<small>Not reached yet: fix the step above first</small>':'';
  return {state,html:'<li class="health-row '+state+'"><span class="health-icon" aria-hidden="true">'+({ok:'✓',fail:'!',pending:'…',unknown:'·'})[state]+'</span><div><strong>'+esc(titles[k])+'</strong>'+note+(failed.length?healthFix(s,k,failed,detailOf,channel):'')+'</div></li>'};
 });
 // Last bump: what really happened when Bumpy last tried, with DISBOARD's own words when known.
 const reply=h.last_reply;
 const theirSide=reply&&/API (?:appears to be|is) down|:sob:|under maintenance/i.test(reply.text);
 const replyHtml=reply?'<blockquote class="health-reply"><small>'+(reply.from==='discord'?'Discord said':reply.from==='bot'?'The bump bot said':'DISBOARD said'+(reply.private?' (only the account saw it)':''))+' · '+ago(reply.at)+'</small>'+esc(reply.text)+'</blockquote>'+(theirSide?'<p class="help">This is a problem on DISBOARD’s side, not your server. Bumpy switches accounts and keeps retrying.</p>':''):'';
 const lastState=s.command_issue_detail?'fail':s.state==='retry'?'warn':s.last_success?'ok':'unknown';
 const lastText=s.command_issue_detail?esc(s.command_issue_detail):lastState==='warn'?'The last '+(s.failures>1?s.failures+' bumps weren’t':'bump wasn’t')+' confirmed. Bumpy keeps retrying automatically.':s.last_success?'Confirmed '+ago(s.last_success)+'.':'No bump yet.';
 const lastRow='<li class="health-row '+(lastState==='warn'?'fail':lastState)+'"><span class="health-icon" aria-hidden="true">'+({ok:'✓',fail:'!',warn:'!',unknown:'·'})[lastState]+'</span><div><strong>Last bump</strong><p>'+lastText+'</p>'+replyHtml+(s.command_issue_code==='not_listed'?'<div class="actions"><a class="primary small" href="https://disboard.org/dashboard/servers" target="_blank" rel="noopener noreferrer">Add it on DISBOARD ↗</a></div>':s.command_issue_code==='listing_unavailable'?'<div class="actions"><a class="secondary small" href="https://disboard.org/server/'+encodeURIComponent(s.guild_id)+'" target="_blank" rel="noopener noreferrer">Open listing ↗</a></div>':'')+'</div></li>';
 const problems=rows.filter(x=>x.state==='fail').length+(lastState==='fail'||lastState==='warn'?1:0);
 // Verdict and the one main action.
 const verdict=checking?['checking','Checking… '+list.length+' of '+total+' accounts','You can close this window. Results also appear on the server card.']
  :r?.inconclusive?['warn','Discord didn’t answer for some accounts','Nothing was changed. Run the check again in a minute.']
  :r?.error?['warn','Check interrupted',esc(r.error)]
  :!s.last_success&&list.every(a=>healthStage(a.code)<0)?['unknown','Not checked yet','Run a check to test each bump account step by step.']
  :problems===1&&lastState==='warn'?['warn','Bumps aren’t being confirmed',theirSide?'DISBOARD is having trouble. Bumpy keeps retrying; nothing to fix on your side.':'Bumpy keeps retrying automatically. Our team is notified if it continues.']
  :!problems&&s.state==='blocked'?['fail','Needs attention',esc(s.detail||'Run a check to see what needs fixing.')]
  :problems?['fail',problems+(problems===1?' thing':' things')+' to fix',s.active?'Bumping continues with the accounts that work.':'Bumping is paused until '+(problems===1?'it is':'they are')+' fixed. Bumpy also rechecks on its own every few hours.']
  :s.active?['ok','Everything works','Next bump: '+(s.projected_due?date(s.projected_due):'as soon as DISBOARD allows')+'.']
  :s.paused_by_customer?['ok','Everything works','Bumping is paused by you.']
  :['ok','Checks passed','Bumping starts after the next check.'];
 const disabled=blocked?' disabled':'';
 const main=s.paused_by_customer
  ?'<button type="button" class="primary" data-action="run-diagnostics" data-resume="true" data-id="'+s.id+'"'+disabled+'>Check &amp; start bumping</button><button type="button" class="secondary" data-action="run-diagnostics" data-id="'+s.id+'"'+disabled+'>Check only</button>'
  :'<button type="button" class="primary" data-action="run-diagnostics"'+(s.active?'':' data-resume="true"')+' data-id="'+s.id+'"'+disabled+'>'+(checking?'Checking…':'Run check')+'</button>';
 const retry=r?.kind==='channel'&&r.ready===false&&r.checked_channel_id;
 const accounts=(r?.results||[]).length?'<details class="health-more"><summary>Each account</summary>'+r.results.map(a=>'<div class="diagnostic-result"><strong>'+esc(a.label)+'</strong>'+badge(a.status)+'<p>'+esc(a.detail)+'</p>'+(isAdmin()?'<button type="button" class="secondary small" data-action="swap-account" data-server="'+s.id+'" data-id="'+a.id+'">Replace account</button>':'')+(hasAdminAccess()&&a.status==='verification_required'?'<button type="button" class="secondary small" data-action="verification-recheck" data-id="'+a.id+'">Verification completed · unlock recheck</button>':'')+'</div>').join('')+'<p class="help">Last check: '+date(r.finished||r.started)+'</p></details>':'';
 const history=(h.history||[]).length?'<details class="health-more"><summary>Recent activity</summary><ul class="health-history">'+h.history.map(e=>'<li><small>'+ago(e.created_at)+'</small>'+badge(e.kind)+'<span>'+esc(e.message)+'</span></li>').join('')+'</ul></details>':'';
 return '<div class="health-verdict '+verdict[0]+'" role="status"><strong>'+verdict[1]+'</strong><p>'+verdict[2]+'</p>'+(checking?'<progress max="'+total+'" value="'+list.length+'"></progress>':'')+'</div>'
  +'<ul class="health-list">'+rows.map(x=>x.html).join('')+lastRow+'</ul>'
  +(retry?'<p class="help">The new channel '+esc(r.checked_channel_id)+' did not pass, so your saved channel was kept.</p>':'')
  +'<div class="actions">'+main+(retry?'<button type="button" class="secondary" data-action="retry-channel" data-id="'+s.id+'"'+disabled+'>Retry new channel</button>':'')+'<button type="button" class="secondary" data-action="change-channel" data-id="'+s.id+'"'+(checking?' disabled':'')+'>Use a different channel</button></div>'
  +(cooldown&&!checking?'<p class="help">You can run another check at '+date(s.diagnostics_available)+'.</p>':'')
  +accounts+history
  +'<p class="help">Server ID '+esc(s.guild_id)+' · Channel '+esc(s.channel_name?'#'+s.channel_name+' ('+s.channel_id+')':s.channel_id)+' · <a href="'+discordInvite+'" target="_blank" rel="noopener noreferrer">Contact support ↗</a></p>';
}
function openDiagnostics(s){if(!s)return;dialog.close();editor('Health check · '+s.name,diagnosticFields(s),()=>{},'Close');document.querySelector('#cancel-dialog').hidden=true;dialog.dataset.diagnostics=s.id;loadHealth(s.id);}
document.addEventListener('change',e=>{const el=e.target;if(el.matches?.('[data-token-pick]')){const id=el.dataset.tokenPick,was=tokenSel.has(id);if(e.target.closest('tr'))e.target.closest('tr').classList.toggle('sel',el.checked);if(el.checked)tokenSel.add(id);else tokenSel.delete(id);if(e.shiftKey&&tokenLastAnchor&&tokenLastAnchor!==id){const rows=[...document.querySelectorAll('[data-token-pick]')].map(x=>x.dataset.tokenPick);const i=rows.indexOf(tokenLastAnchor),j=rows.indexOf(id);if(i>=0&&j>=0)for(const k of rows.slice(Math.min(i,j),Math.max(i,j)+1))el.checked?tokenSel.add(k):tokenSel.delete(k);}tokenLastAnchor=id;render();return;}
 if(el.matches?.('[data-token-all]')){const rows=[...document.querySelectorAll('[data-token-pick]')].map(x=>x.dataset.tokenPick);if(el.checked)rows.forEach(id=>tokenSel.add(id));else rows.forEach(id=>tokenSel.delete(id));render();return;}
 if(el.matches?.('[data-clear-sel]'))tokenClearSelection();});
document.addEventListener('click',e=>{if(e.target.matches?.('[data-clear-sel]'))tokenClearSelection();});
// Indeterminate state is a property, not an attribute.
const applyIndeterminate=()=>{for(const el of document.querySelectorAll('[data-token-all]'))el.indeterminate=el.hasAttribute('data-indeterminate');};
const prevRender=render;window.render=function(){prevRender();applyIndeterminate();};
let diagnosticPolling=false;setInterval(async()=>{const id=dialog.open&&dialog.dataset.diagnostics;if(!id||diagnosticPolling||document.hidden)return;diagnosticPolling=true;try{const next=await api('/api/dashboard'+(scope?'?customer='+encodeURIComponent(scope):''));if(dialog.open&&dialog.dataset.diagnostics===id){data=next;csrf=data.csrf;render();const server=data.servers.find(s=>s.id===id);if(server){document.querySelector('#fields').innerHTML=diagnosticFields(server);loadHealth(id);}}}catch{}finally{diagnosticPolling=false;}},3000);
// Admin to-do list: what needs a person right now, each with a button to the right place.
let queueGroup='all',queueIndex=0;
const queueGroups={all:'All',urgent:'Urgent',issues:'Incidents',money:'Payments',setups:'Setups',stock:'Stock'};
function queueType(i){
 const prefix=i.key.split(':')[0];
 return prefix==='pool'?'stock':prefix==='server'?'issues':['pay','bill','match','review','overdue'].includes(prefix)?'money':'setups';
}
function todoPanel(){
 if(!Array.isArray(data.todo))return '<section class="panel todo-panel"><div class="panel-head"><h2>Action center unavailable</h2><button class="secondary" data-action="refresh">Retry</button></div></section>';
 const all=data.todo, size=5;
 const groups={all,urgent:all.filter(i=>i.priority===1),issues:[],money:[],setups:[],stock:[]};
 for(const item of all)groups[queueType(item)].push(item);
 const items=groups[queueGroup];
 queueIndex=Math.max(0,Math.min(queueIndex,Math.ceil(items.length/size)-1));
 const start=queueIndex*size;
 const button=g=>g.url?'<a class="secondary small" href="'+esc(g.url)+'" target="_blank" rel="noopener noreferrer">'+esc(g.label)+' ↗</a>':g.page?'<button class="secondary small" data-page="'+esc(g.page)+'">'+esc(g.label)+'</button>':'<button class="secondary small" data-action="'+esc(g.action)+'" data-id="'+esc(g.id)+'">'+esc(g.label)+'</button>';
 const tabs=Object.entries(queueGroups).map(([key,title])=>'<button data-queue="'+key+'" aria-pressed="'+(key===queueGroup)+'">'+title+' <b>'+groups[key].length+'</b></button>').join('');
 const rows=items.slice(start,start+size).map(i=>'<li class="todo-item priority-'+i.priority+'"><div class="grow"><small>'+queueGroups[queueType(i)]+(i.priority===1?' / Urgent':'')+'</small><strong>'+esc(i.title)+'</strong><p>'+esc(i.detail||'')+'</p></div>'+button(i.go)+'</li>').join('');
 const nav=items.length<=size?'':'<div class="ac-nav"><span>'+(start+1)+' &ndash; '+Math.min(start+size,items.length)+' of '+items.length+'</span><button class="secondary small" data-qmove="-1" '+(!start?'disabled':'')+'>Previous</button><button class="secondary small" data-qmove="1" '+(start+size>=items.length?'disabled':'')+'>Next</button></div>';
 return '<section class="panel todo-panel ac"><div class="panel-head"><h2>Action center</h2><span class="badge '+(groups.urgent.length?'blocked':all.length?'retry':'ready')+'">'+(groups.urgent.length?groups.urgent.length+' urgent':all.length?all.length+' open':'All clear')+'</span></div><div class="ac-tabs" role="group" aria-label="Filter tasks">'+tabs+'</div>'+(rows?'<ol class="todo-list" start="'+(start+1)+'">'+rows+'</ol>':'<div class="empty">'+(all.length?'No tasks in this view.':'No outstanding tasks.')+'</div>')+nav+'</section>';
}
function emailBanner(){const v=data.user?.email;let off=false;try{off=localStorage.getItem('bumpy-email-later')>Date.now();}catch{}if(isAdmin()||data.impersonating||data.team_view||!v?.asked||v.required||off)return '';return '<section class="em-banner"><div><strong>Add your email</strong><p>So you never miss a renewal reminder or a server that needs you. It takes a few seconds.</p></div><div class="actions"><button class="primary small" data-action="email-change">Add email</button><button class="secondary small" data-action="email-later">Later</button></div></section>';}
// Owner data for Overview and Settings: connections, spare bump accounts, open requests. Loaded on demand.
let adminConn=null,adminConnLoading=false;
function loadConnections(){if(adminConnLoading||(adminConn&&Date.now()-adminConn.loaded<30000))return;adminConnLoading=true;
 api('/api/admin/connections','GET',undefined,true).then(v=>{adminConn={...v,loaded:Date.now()};}).catch(()=>{}).finally(()=>{adminConnLoading=false;if(['overview','settings'].includes(page))render();});}
// Overview snapshot: who renews in the next 7 days, and the money and work waiting.
// Renewals due in the next 7 days: who, how they pay, how much, when.
function renewalsPanel(){
 const b=data.overview_only?data:billingData,soon=(b?.customers||[]).filter(x=>x.billing&&!x.billing.lifetime&&x.days_until_due!=null&&x.days_until_due>=0&&x.days_until_due<=7).sort((x,y)=>x.days_until_due-y.days_until_due);
 const how=x=>x.billing.method==='trial'?'Free trial ends':x.billing.method==='patreon'?'Patreon · check renewal':(x.billing.method.charAt(0).toUpperCase()+x.billing.method.slice(1))+(x.billing.amount_cents>0?' · '+money(x.billing.amount_cents,x.billing.currency):'');
 const when=d=>d===0?'Today':d===1?'Tomorrow':'In '+d+' days';
 return '<section class="panel"><div class="panel-head"><h2>Renewals in the next 7 days</h2><span class="badge">'+(b?soon.length:'…')+'</span></div>'+
  (!b?'<div class="empty">Loading…</div>':soon.length?soon.slice(0,6).map(x=>'<div class="queue-row"><div class="grow"><strong>'+esc(x.display_name)+'</strong><small>'+esc(how(x))+'</small></div><time>'+when(x.days_until_due)+'</time></div>').join('')+(soon.length>6?'<div class="queue-note">And '+(soon.length-6)+' more on the Billing tab.</div>':''):'<div class="empty"><strong>Nothing due this week</strong>Renewals show here a week before their date.</div>')+
  '<div class="queue-note"><button class="secondary small" data-page="billing">Open Billing →</button></div></section>';
}
// The owner's Overview: how bumping went, what's stuck, who renews, what happened, and service health.
function adminOverview(){
 loadConnections();if(!data.overview_only&&!billingLoading&&(!billingData||Date.now()-billingData.loaded>60000))loadBilling().then(()=>{if(page==='overview')render();});
 const c=adminConn,b=data.overview_only?data:billingData,sv=data.servers;
 const attention=sv.filter(v=>['blocked','retry'].includes(v.state)),active=sv.filter(v=>v.active).length,paused=sv.filter(v=>!v.active&&!['blocked','retry'].includes(v.state)).length;
 const current=data.customers.filter(u=>u.active&&!u.service_paused&&u.billing&&!u.billing.access?.blocked),paying=current.filter(u=>!['trial','promo'].includes(u.billing.method)).length,trials=current.filter(u=>u.billing.method==='trial').length;
 const tried=Number(c?.bumps24?.attempts||0),confirmed=Number(c?.bumps24?.confirmed||0),rate=tried?Math.min(100,confirmed/tried*100):null,cur=b?.revenue?.currencies?.[0];
 const card=(label,value,sub,to,tone='')=>'<button class="stat stat-link" data-page="'+to+'"><span class="stat-label">'+label+'</span><span class="stat-value '+tone+'">'+value+'</span><small>'+sub+'</small></button>';
 const cards='<div class="stats">'+
  card('Bumps · last 24 hours',c?confirmed.toLocaleString():'…',!c?'':rate===null?'No attempts in the last day':(rate>=99.95?'100':rate.toFixed(1))+'% of '+tried.toLocaleString()+' attempts confirmed','activity',rate!==null&&rate<95?'warn':'accent')+
  card('Servers bumping',active+' of '+sv.length,(attention.length?attention.length+(attention.length===1?' needs attention':' need attention'):'None need attention')+(paused?' · '+paused+' paused':''),'servers',attention.length?'warn':'')+
  card('Active non-trial plans',paying,trials?trials+' on a free trial':'No free trials running','customers')+
  card('Monthly plan value',cur?esc(money(cur.total_monthly_cents,cur.currency)):b?'—':'…',cur?esc(money(cur.recorded_receipts_cents,cur.currency))+' recorded this month':'','billing')+'</div>';
 const reason=v=>(v.accounts||[]).find(x=>x.status!=='ready'&&x.detail)?.detail||v.detail||'Open Health check to see why.';
 const stuck='<section class="panel"><div class="panel-head"><h2>Needs attention</h2><span class="badge '+(attention.length?'blocked':'ready')+'">'+(attention.length?attention.length+' server'+(attention.length===1?'':'s'):'No alerts')+'</span></div>'+
  (attention.length?attention.slice(0,6).map(v=>'<div class="queue-row"><div class="grow"><strong>'+esc(v.name)+'</strong><small>'+esc(customerName(v.customer_id))+' · '+esc(reason(v))+'</small></div><button class="secondary small" data-action="diagnostics" data-id="'+esc(v.id)+'">Health check</button></div>').join('')+(attention.length>6?'<div class="queue-note">And '+(attention.length-6)+' more on the Servers tab.</div>':''):'<div class="empty"><strong>No blocked or retrying servers</strong>Stuck servers show here with the reason.</div>')+
  '<div class="queue-note"><button class="secondary small" data-page="servers">Open Servers →</button></div></section>';
 const recent='<section class="panel"><div class="panel-head"><h2>Recent updates</h2>'+(data.admin_unread?'<span class="badge retry">'+data.admin_unread+' unread</span>':'<span class="badge">All read</span>')+'</div>'+
  (!c?'<div class="empty">Loading…</div>':c.recent.length?c.recent.map(n=>'<div class="queue-row'+(n.read_at?'':' unread-row')+'"><div class="grow"><strong>'+esc(n.title)+'</strong><small>'+(n.customer_id?esc(customerName(n.customer_id))+' · ':'')+ago(n.created_at)+'</small></div></div>').join(''):'<div class="empty">Nothing yet.</div>')+
  '<div class="queue-note"><button class="secondary small" data-page="notifications">Open Notifications →</button>'+(c?.open_requests?' <button class="secondary small" data-page="requests">'+c.open_requests+' open request'+(c.open_requests===1?'':'s')+' →</button>':'')+'</div></section>';
 const problems=data.account_problems??sv.flatMap(v=>v.accounts||[]).filter(x=>['invalid','verification_required','no_access'].includes(x.status)).length,running=data.worker_enabled&&data.live_available;
 const health='<section class="panel"><div class="panel-head"><h2>Service health</h2>'+badge(running?'ready':'paused')+'</div><div class="panel-body">'+
  [['Auto bumping',running?'Running':'Paused'],['Worker last checked',ago(data.operations?.heartbeat)],['Open retry incidents',data.operations?.incidents||0],['Accounts with problems',problems]].map(([l,v])=>'<div class="health-item"><span class="muted">'+l+'</span><strong>'+v+'</strong></div>').join('')+adminHealthRows()+'</div></section>';
 return heading('Overview','Monitor service health, renewals and customer requests.','<button class="secondary" data-action="refresh">↻ Refresh</button>')+cards+todoPanel()+'<div class="grid">'+stuck+renewalsPanel()+'</div><div class="grid">'+recent+health+'</div>';
}
// Service health extras: is crypto checkout working, and are there spare bump accounts for new setups.
function adminHealthRows(){
 loadConnections();const c=adminConn,h=c?.heleket,p=c?.pool;
 const crypto=!c?'…':!h.configured?'Not connected':h.error?'<span class="error">Down</span>':'Working'+(h.checked_at?' · checked '+ago(h.checked_at).toLowerCase():'');
 const spare=!c?'…':p.ready+' ready'+(p.level==='out'?' · <span class="error">empty</span>':p.level==='low'?' · low':'');
 return '<div class="health-item"><span class="muted">Crypto payments</span><strong>'+crypto+'</strong></div><div class="health-item"><span class="muted">Spare bump accounts</span><strong>'+spare+'</strong></div>';
}
// Settings → Connections: every outside service in one list, each with its status and the way to its settings.
function connectionsPanel(){
 loadConnections();const c=adminConn;
 const tag=(ok,warn,label)=>'<span class="badge '+(ok?'ready':warn?'retry':'paused')+'">'+label+'</span>';
 const bot=v=>!v.configured?tag(false,false,'Not set up'):v.online?tag(true,false,'Online'):tag(false,true,'Offline');
 const items=!c?[]:[
  ['Discord sign-in','Customers sign in and pay with their Discord account.',c.discord_signin.configured?tag(true,false,'Connected'):tag(false,false,'Not set up'),'<button class="secondary small" data-action="purchase-oauth">Settings</button>'],
  ['Email','Receipts, renewal reminders and setup updates (Resend).',!c.email.configured?tag(false,false,'Not set up'):!c.email.enabled?tag(false,true,'Turned off'):c.email.error?tag(false,true,'Last send failed'):tag(true,false,'Connected'),'<button class="secondary small" data-action="email-settings">Settings</button>'],
  ['Patreon','PayPal and card payments; memberships are checked by themselves.',!c.patreon.configured?tag(false,false,'Not set up'):c.patreon.error?tag(false,true,'Needs attention'):tag(true,false,'Connected'),'<button class="secondary small" data-page="billing">Open in Billing</button>'],
  ['Heleket','Crypto payments; checked every hour.',!c.heleket.configured?tag(false,false,'Not set up'):c.heleket.error?tag(false,true,'Down'):tag(true,false,'Working'),'<button class="secondary small" data-page="billing">Open in Billing</button>'],
  ['Bumpy bot','Adds bump accounts to servers and sends customer messages.',bot(c.bot),'<button class="secondary small" data-page="bots">Open Bots</button>'],
  ['Staff bot','Staff alerts and tickets in your Discord.',bot(c.staff_bot),'<button class="secondary small" data-page="bots">Open Bots</button>']];
 const problems=c?[c.patreon.configured&&c.patreon.error,c.heleket.configured&&c.heleket.error,c.email.configured&&c.email.enabled&&c.email.error].filter(Boolean):[];
 const offline=c?[c.bot,c.staff_bot].filter(v=>v.configured&&!v.online).length:0,missing=c?[c.discord_signin.configured,c.email.configured,c.patreon.configured,c.heleket.configured,c.bot.configured,c.staff_bot.configured].filter(v=>!v).length:0;
 const attention=problems.length+offline,summary=!c?'<span class="badge">…</span>':attention?tag(false,true,attention+' need'+(attention===1?'s':'')+' attention'):missing?tag(false,false,missing+' not set up'):tag(true,false,'All good');
 return '<section class="panel connections-panel"><div class="panel-head"><h2>Connections</h2>'+summary+'</div><div class="panel-body">'+
  (c?items.map(([name,what,state,action])=>'<div class="connection-row"><div class="grow"><h3>'+name+' '+state+'</h3><p>'+what+'</p></div>'+action+'</div>').join('')+(problems.length?'<p class="help">'+problems.map(esc).join('<br>')+'</p>':''):'<div class="empty">Loading…</div>')+'</div></section>';
}
function firstSetup(slots,ended=false){
 if(!slots||data.team_view||data.billing?.access?.blocked&&!ended||slots.previously_paid&&ended)return '';
 const plan=Boolean(slots.verified && slots.total>0 && !ended);
 const server=data.servers.length>0;
 if(data.servers.some(s=>s.active||s.last_success)||(!ended && !plan && (slots.method||slots.previously_paid||server)))return '';
 const steps=[['Account created',true],[ended?'Choose a paid plan':'Choose trial or plan',plan],[ended&&server?'Setup saved':'Add a server',server],['Start bumping',false]];
 const current=steps.findIndex(([,done])=>!done);
 const next=!plan?'':server?'<button class="secondary small" data-page="servers">Check setup →</button>':slots.free?'<a class="button primary" href="/purchase?setup=1">Add a server →</a>':'<a class="button" href="/billing">Check slots →</a>';
 return '<section class="setup-track"><div><strong>'+steps.filter(([,done])=>done).length+' of 4 complete</strong>'+next+'</div><ol>'+
 steps.map(([title,done],i)=>'<li class="'+(done?'done':i===current?'next':'')+'"'+(i===current?' aria-current="step"':'')+'><b>'+(done?'✓':i+1)+'</b>'+title+'</li>').join('')+'</ol></section>';
}
function customerSnapshot(){
 const counts={running:0,paused:0,action:0,pending:0};
 const owners=new Map(data.customers.map(c=>[c.id,c]));
 for(const v of data.servers)counts[customerStatus(v,owners.get(v.customer_id))]++;
 const current=Number(data.confirmed_today||0),before=data.confirmed_previous,delta=current-before;
 const trend=before==null?'Last 24 hours':(!delta?'Same as yesterday':(delta>0?'+':'')+delta+' vs previous 24h');
 const tile=(name,value,detail,to,state='')=>'<button class="stat stat-link" data-page="'+to+'" data-cs-target="'+state+'"><span class="stat-label">'+name+'</span><span class="stat-value">'+value+'</span><small>'+detail+'</small></button>';
 return '<section class="stats customer-snapshot" aria-label="Server activity">'+
 tile('Running',counts.running+' / '+data.servers.length,'View all setups','servers','all')+
 tile('Confirmed / 24h',current.toLocaleString(),trend,'activity')+
 tile('In progress',counts.pending,'Setup and retries','servers','pending')+
 tile('Paused',counts.paused,'Review paused setups','servers','paused')+'</section>';
}
function weekActivity(){
 const days=data.activity_days||[];
 if(days.length!==7)return '';
 const peak=Math.max(1,...days.map(d=>d.count)),total=days.reduce((acc,d)=>acc+d.count,0);
 const bars=days.map((d,i)=>{
   const date=new Date(d.date+'T12:00:00Z');
   const label=i===6?'Today':date.toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'});
   const name=date.toLocaleDateString(undefined,{day:'numeric',month:'long',timeZone:'UTC'});
   return '<li title="'+esc(name)+' / '+d.count+' confirmed"><div><b>'+d.count+'</b><meter aria-label="'+esc(name)+' confirmations" min="0" max="'+peak+'" value="'+d.count+'"></meter><i data-height="'+(d.count?Math.max(1,Math.round(d.count/peak*100)):0)+'"></i></div><small>'+label+'</small></li>';
 }).join('');
 return '<section class="panel weekly"><header><div><h2>Confirmed bumps</h2><p>7 days including today</p></div><strong>'+total.toLocaleString()+'</strong></header><ol>'+bars+'</ol></section>';
}
function upcomingSetups(){
 const owners=new Map(data.customers.map(c=>[c.id,c]));
 const queue=data.servers.filter(s=>s.active&&s.projected_due&&customerStatus(s,owners.get(s.customer_id))==='running').sort((a,b)=>a.projected_due-b.projected_due).slice(0,4);
 if(!queue.length)return '<section class="panel next-setups"><h2>Up next</h2><p>Scheduled setups will appear here once they are running.</p><button class="secondary small" data-page="servers">Review servers</button></section>';
 return '<section class="panel next-setups"><header><h2>Up next</h2><button class="text-button" data-page="servers">View servers &rarr;</button></header><ol>'+queue.map(v=>'<li>'+identityImage(v.icon_url,v.name)+'<div><strong>'+esc(v.name)+'</strong><small>'+esc(modeLabel(v))+'</small></div><time title="'+esc(date(v.projected_due))+'">'+esc(untilText(v.projected_due))+'</time></li>').join('')+'</ol></section>';
}
function overview(){
 if(isAdmin())return adminOverview();
 const slots=data.user.slots;
 const endedTrial=slots?.method==='trial' && data.billing?.access?.blocked;
 const emptyAccount=slots && !slots.previously_paid && !slots.method && !slots.total && !data.servers.length;
 if(!data.team_view && (emptyAccount || endedTrial)){
   const used=endedTrial || slots.trial_claimed;
   const saved=used && data.servers.length>0;
   const title=used?'Continue after your trial':'Set up your first server';
   const waiting=slots.trial_waiting&&!slots.trial_available;
   const trialAction=slots.trial_available?'Start free trial':'Notify me when trials reopen';
   const detail=endedTrial?esc(savedTrialText(data.billing)):saved?'Your server setup is saved. Choose a paid plan to resume service.':'Choose how many slots you need. You can add your servers after payment.';
   return '<section class="welcome-board"><header><div><h1>'+title+'</h1><p>'+ (used?detail:'Choose how you want to get started.')+'</p></div><img src="/ghost.png" alt="" width="72" height="72"></header>'+firstSetup(slots,endedTrial)+'<div class="welcome-options'+(!used&&slots.trial_available?' trial-open':'')+'">'+
     '<article><span class="welcome-tag">'+(used?'Ended':slots.trial_available?'7 days':'Waitlist')+'</span><h2>'+(used&&data.billing?.trial?.bumps?Number(data.billing.trial.bumps)+' confirmed bumps during your trial.':used?'Your trial':'Free trial')+'</h2><p>'+(used?'You’ve already used your free trial on this account.':slots.trial_available?'One bumper for 7 days. No card required.':waiting?'You’re on the list. We’ll email you when a spot opens.':'All spots are taken. Get one email when a trial spot opens.')+'</p>'+
     (used?'<a class="secondary" href="/billing">View billing</a>':waiting?'':'<a class="secondary" href="/purchase?trial=1">'+trialAction+'</a>')+'</article>'+
     '<article class="welcome-paid"><span class="welcome-tag">From $4.88 / month</span><h2>Monthly plans</h2><p>Each slot covers one bot on one server. Split slots across servers or use several together.</p><a class="primary" href="/purchase?more=1">Choose a plan <span aria-hidden="true">→</span></a></article></div></section>'+emailBanner()+(saved?serverTable():'');
 }
 if(!data.team_view){
   const total=data.servers.length;
   const more=total>4?'<div class="actions"><button class="secondary" data-page="servers">View all '+total+' setups &rarr;</button></div>':'';
   return heading('Welcome back, '+esc(data.user.display_name||data.user.username||'there'),'Your server activity at a glance.','<button class="secondary" data-action="refresh">Refresh</button>')+
     firstSetup(slots)+customerAttention()+(total?customerSnapshot()+'<div class="activity-pair">'+weekActivity()+upcomingSetups()+'</div>':'')+slotCards()+emailBanner()+
     (total?serverTable(4)+more:'');
 }
 const active=data.servers.filter(s=>s.active).length, invalid=data.servers.flatMap(s=>s.accounts).filter(a=>['invalid','verification_required','no_access'].includes(a.status)).length;
 const confirmed=data.confirmed_today;
 const queue=data.servers.filter(s=>s.active&&s.projected_due).sort((a,b)=>a.projected_due-b.projected_due).slice(0,5);
 return heading(isAdmin()?'Bump dashboard':data.team_view?esc(data.team_view.owner_name)+'’s dashboard':'Your dashboard',isAdmin()?'A clear view of your customers and every scheduled bump.':'Check your servers and see what’s scheduled next.','<button class="secondary" data-action="refresh">↻ Refresh</button>')+
 firstSetup(slots)+(isAdmin()?todoPanel():customerAttention())+'<div class="stats">'+(isAdmin()?[['Managed servers',data.servers.length,active+' active',''],['Customers',data.customers.length,'Across your service',''],['Recent confirmations',confirmed,'Confirmed in the past 24 hours','accent'],['Needs attention',data.servers.filter(s=>s.state==='blocked'||s.state==='retry').length,'Blocked or retrying servers','']]:(n=>[[data.team_view?'Shared servers':'Your servers',data.servers.length,active+' running',''],['Bumps · 24 hours',confirmed,'Confirmed bumps','accent'],['Needs review',n,n?'Check server status':'All clear','']])(data.servers.filter(s=>['blocked','retry','billing_suspended'].includes(s.state)||customerStatus(s)==='action').length)).map(([label,value,note,cls])=>'<div class="stat"><div class="stat-label">'+label+'</div><span class="stat-value '+cls+'">'+value+'</span><small>'+note+'</small></div>').join('')+'</div>'+
 emailBanner()+slotCards()+'<div class="grid"><section class="panel"><div class="panel-head"><h2>Up next</h2><span class="badge">Projected schedule</span></div>'+
 (queue.length?queue.map((s,i)=>'<div class="queue-row"><div class="queue-number">'+(i+1)+'</div><div class="grow"><strong>'+esc(s.name)+'</strong>'+(isAdmin()?'<small>'+esc(customerName(s.customer_id))+'</small>':'')+'</div><time>'+date(s.projected_due)+'</time></div>').join(''):'<div class="empty"><strong>Your queue is quiet</strong>Activate a server to see its projected schedule.</div>')+
 '<div class="queue-note">'+(isAdmin()?'DISBOARD times shift to preserve spacing and require confirmation. Custom commands use separate intervals and record sends.':'Times are estimates. Bumps happen as soon as each listing site allows.')+'</div></section>'+(isAdmin()?'<section class="panel"><div class="panel-head"><h2>Service health</h2>'+badge(data.worker_enabled&&data.live_available?'ready':'paused')+'</div><div class="panel-body"><div class="health-item"><span class="muted">Auto bumping</span><strong>'+(data.worker_enabled&&data.live_available?'Running':'Paused')+'</strong></div><div class="health-item"><span class="muted">Account failures</span><strong>'+invalid+'</strong></div><div class="health-item"><span class="muted">Confirmation tracking</span><strong>Enabled</strong></div>'+(isAdmin()?'<div class="health-item"><span class="muted">Worker last checked</span><strong>'+ago(data.operations?.heartbeat)+'</strong></div><div class="health-item"><span class="muted">Open retry incidents</span><strong>'+(data.operations?.incidents||0)+'</strong></div>':'')+'<div class="health-item"><span class="muted">Connected for checks</span><strong>'+data.connected_accounts+'</strong></div>'+(isAdmin()?adminHealthRows():'')+'<div class="health-foot">Command connections open when needed. Pro setups also keep a read-only listener to follow other members’ bumps. Check history for confirmed results. Saved schedules resume when the service starts again.</div></div></section>':'')+'</div>'+(isAdmin()?'<div class="actions"><button class="secondary small" data-page="servers">Open all '+data.servers.length+' servers →</button></div>':serverTable(6)+(data.servers.length>6?'<div class="actions"><button class="secondary small" data-page="servers">View all '+data.servers.length+' servers →</button></div>':''));
}
function customerPage(){
 const byCustomer=new Map();
 for(const v of data.servers){
   if(!byCustomer.has(v.customer_id))byCustomer.set(v.customer_id,[]);
   byCustomer.get(v.customer_id).push(v);
 }
 const v=listViews.customers,q=customerFilter.trim().toLowerCase();
 const matches=sortedRows('customers',data.customers.filter(c=>{
   const state=c.billing?.access?.blocked?'suspended':c.service_paused||!c.active?'paused':'active';
   if(v.state==='empty'?byCustomer.has(c.id):v.state!=='all'&&state!==v.state)return false;
   return !q||[c.id,c.display_name,c.username,c.discord_id,c.email,c.billing?.patreon_name].join(' ').toLowerCase().includes(q);
 }),x=>byCustomer.get(x.id)?.length||0);
 const result=directoryPage('customers',matches,q);

 return heading('Customers','Manage access, server allocations, and service status.','<input class="search" id="customer-search" placeholder="Search customers…" aria-label="Search customers" value="'+esc(customerFilter)+'"><button class="primary" data-action="new-customer">+ New customer</button>'+sortControl('customers'))+result.top+'<div class="panel"><div class="table-wrap"><table class="customer-list"><thead><tr><th>Customer</th><th>Servers</th><th>Spacing</th><th>Access</th><th>Actions</th></tr></thead><tbody>'+
 result.rows.map(c=>'<tr><td><strong>'+esc(c.display_name)+'</strong><small>'+esc(c.username)+'</small>'+(c.email?'<small>✉ '+esc(c.email)+'</small>':'')+'<small>'+esc(c.customer_mode==='advanced'?'Advanced · '+c.server_slots+' slots':'Regular')+'</small>'+(c.billing?.patreon_name?'<small>Patreon: '+esc(c.billing.patreon_name)+'</small>':'')+'</td><td>'+(byCustomer.has(c.id)?'<button class="text-button" data-list-owner="'+esc(c.id)+'" aria-label="View servers for '+esc(c.display_name)+'">'+byCustomer.get(c.id).length+' ↗</button>':'0')+'</td><td>'+esc(byCustomer.has(c.id)?timingSummary(c,byCustomer.get(c.id)):'No servers')+'</td><td>'+badge(c.service_paused?'service_paused':c.billing?.access?.blocked?'billing_suspended':c.active?'ready':'paused')+'<small>'+(c.has_password?'Login configured':'Set a password to enable login')+'</small></td><td><div class="actions"><button class="secondary small" data-action="view-customer" data-id="'+c.id+'">View dashboard</button><button class="secondary small" data-action="billing-edit" data-id="'+c.id+'">Billing</button><button class="secondary small" data-action="edit-customer" data-id="'+c.id+'">Edit</button><button class="secondary small" data-action="pause-service" data-id="'+c.id+'">'+(c.service_paused?'Resume service':'Pause service')+'</button></div></td></tr>').join('')+'</tbody></table></div>'+(matches.length?'':'<div class="empty" role="status">'+(data.customers.length?'No matching customers. Try a name, email or Discord ID.':'Add your first customer to get started.')+'</div>')+'</div>'+result.bottom;
}

// ---- Accounts (token pool): real health, filters, bulk login checks (original dashboard styles) ----
let tokenView='all';
function selectionBar(rows,all){
 const picked=all.filter(t=>tokenSel.has(t.id)),n=picked.length;
 const held=picked.filter(t=>t.quarantined).length,free=picked.filter(t=>!t.quarantined).length;
 const deletable=picked.filter(t=>!t.assignments.length).length,instant=picked.filter(t=>!t.bot_ready&&data.token_stock?.bot?.ready).length;
 const b=(a,d,label,extra='')=>'<button class="'+(a==='delete'?'danger':'secondary')+' small" data-action="'+a+'"'+(d?' disabled':'')+extra+'>'+label+'</button>';
 return '<div class="token-bulkbar" role="toolbar" aria-label="Selection"><div class="tb-left"><strong>'+n+' selected</strong>'+(n>rows.length?' <small>('+rows.filter(t=>tokenSel.has(t.id)).length+' on this page)</small>':'')+'</div><div class="tb-actions">'+
  b('bulk-hold',!free,'Hold ('+free+')')+b('bulk-release',!held,'Release hold ('+held+')')+b('bulk-check',data.emergency?.checks===false||(data.token_check||{}).running,'Check logins')+
  (data.token_stock?.bot?.ready?b('bulk-authorize-link',!instant,'Copy authorize link ('+instant+')'):'')+
  b('bulk-copy-tokens',!n,'Copy tokens ('+n+')')+
  b('delete',!deletable,'Delete ('+deletable+')')+b('clear-selection',0,'Clear','')+'</div></div>';
}
const tokenSel=new Set();let tokenLastAnchor='';
function tokenClearSelection(){if(!tokenSel.size)return false;tokenSel.clear();tokenLastAnchor='';return true;}
function tokenSelectedRows(all){return all.filter(t=>tokenSel.has(t.id));}

const tokenHealth={working:['Working','ready'],stale:['Not checked recently','untested'],unchecked:['Never checked','untested'],dead:['Login failed','invalid'],verify:['Needs verification','verification_required'],no_access:['No server access','no_access'],held:['Held','paused'],checking:['Checking…','checking']};
function tokenGroups(all){return {all,working:all.filter(t=>t.health==='working'),attention:all.filter(t=>['dead','verify','no_access'].includes(t.health)),unchecked:all.filter(t=>['stale','unchecked'].includes(t.health)),free:all.filter(t=>!t.instant_hold&&!t.assignments.length&&!t.quarantined&&t.status==='ready'&&!['dead','verify','no_access','held','checking'].includes(t.health)),in_use:all.filter(t=>t.assignments.length),held:all.filter(t=>t.instant_hold||t.health==='held')};}
function tokensPage(){
 const all=data.tokens||[],job=data.token_check||{},groups=tokenGroups(all),q=filter.toLowerCase();
 const rows=sortedRows('tokens',groups[tokenView]||all).filter(t=>!q||(t.label+' '+t.discord_id+' '+t.assignments.map(a=>(a.discord_name||a.name)+' '+a.customer).join(' ')).toLowerCase().includes(q));
 const deadFree=all.filter(t=>t.status==='invalid'&&!t.quarantined&&!t.assignments.length).length,deadUsed=all.filter(t=>['dead','verify'].includes(t.health)&&t.assignments.length).length;
 const views=[['all','All'],['working','Working'],['attention','Needs attention'],['unchecked','Not checked lately'],['free','Free to use'],['in_use','In use'],['held','Held']];
 const healthBadge=t=>{if(t.instant_hold&&!t.quarantined&&t.status==='ready')return '<span class="badge untested">Held · needs instant join</span>';const [label,cls]=tokenHealth[t.health]||[t.health,'untested'];return '<span class="badge '+cls+'">'+esc(label)+'</span>';};
 return (data.emergency?.checks===false?'<div class="banner support">Pool login checks are paused in Emergency Room. New imports will remain unchecked.</div>':'')+heading('Bump accounts','Your pool of bump accounts. Their tokens are encrypted; copying them requires your password.','<button class="primary" data-action="import-tokens">+ Add tokens</button><button class="secondary" data-action="check-tokens" data-scope="all" '+(data.emergency?.checks===false||job.running?'disabled':'')+'>Check all logins</button>'+(deadFree?'<button class="danger" data-action="remove-dead">Remove '+deadFree+' failed</button>':''))+
 (data.token_stock?(st=>'<section class="panel pool-stock '+st.level+'"><div class="panel-body"><p><strong>'+st.ready+' free working account'+(st.ready===1?'':'s')+'</strong> · enough for '+st.bumpers+' new bumper'+(st.bumpers===1?'':'s')+(st.unchecked?' · '+st.unchecked+' not checked yet':'')+(st.bot?.ready?' · '+st.bot.free+' free with instant join ('+st.bot.authorized+' authorized in total)':'')+'</p>'+(st.waiting?.setups?'<p class="server-notice">'+st.waiting.setups+' setup'+(st.waiting.setups===1?' is':'s are')+' waiting for '+st.waiting.accounts+' account'+(st.waiting.accounts===1?'':'s')+(st.waiting.paying?' ('+st.waiting.paying+' paying)':'')+'. Add tokens and they are handed out automatically, paying customers first.</p>':'')+(st.trials?'<p class="help">Free trials: <strong>'+(st.trials.open?st.trials.open+' open':'closed')+'</strong> · '+st.trials.running+' of '+st.trials.max+' trial spots in use · '+st.trials.reserve+' free accounts always kept for dead-account swaps. Paying customers can use any free account.'+(st.trials.open?'':st.trials.limited_by==='cap'?' A spot opens when a trial ends or becomes a paid plan.':' Trials open again by themselves when you add tokens.')+'</p>':'')+'<p class="help">'+(st.level==='out'?'Out of free accounts. New setups and automatic replacements are waiting: add tokens now.':st.level==='low'?'Running low. Add tokens soon so new customers and automatic replacements don’t get stuck.':'Each new bumper uses '+st.per_bumper+'. When an account on a live server stops working, Bumpy swaps in one of these automatically.')+'</p>'+(st.bot?.ready?'<div class="authorize-any"><div><strong>⚡ Authorize accounts for instant join</strong><small>One link for every account. Bookmark it, log in to Discord as any pool account in a private window, open the bookmark and press Authorize.</small></div><div class="actions"><button class="primary small" data-action="bot-link-any">Copy authorize link</button><button class="secondary small" data-action="bot-link-renew" title="Makes a new link. The old bookmark stops working.">New link</button></div></div>':'')+'</div></section>')(data.token_stock):'')+
 '<div class="stats">'+[['working','Working','Login or bump worked in the last 3 days'],['attention','Needs attention','Login failed, needs verification or lost access'],['unchecked','Not checked lately','No login check or bump in 3 days'],['free','Free to use','Checked, authorized for instant join and unassigned']].map(([key,label,note])=>'<div class="stat"><div class="stat-label">'+label+'</div><span class="stat-value">'+groups[key].length+'</span><small>'+note+'</small></div>').join('')+'</div>'+
 (job.running?'<section class="panel"><div class="panel-body"><p><strong>Checking logins… '+job.done+' of '+job.total+'</strong></p><progress class="token-progress" max="'+Math.max(1,job.total)+'" value="'+job.done+'"></progress><p class="help">One account at a time with a short pause, so Discord never sees a burst. Bumping keeps running meanwhile.</p></div></section>'
  :job.finished&&Date.now()-job.finished<15*60000?'<section class="panel"><div class="panel-body"><p><strong>Login check finished '+ago(job.finished)+'</strong></p><p class="help">'+(job.counts.ready||0)+' working · '+(job.counts.invalid||0)+' login failed · '+(job.counts.verification_required||0)+' need verification · '+(job.counts.unavailable||0)+' could not be reached</p></div></section>':'')+
 (deadUsed?'<p class="server-notice">'+deadUsed+' account'+(deadUsed===1?'':'s')+' in use can’t log in. Their servers need a replacement account.</p>':'')+
 '<section class="panel"><div class="server-toolbar"><div class="actions"><input class="search" id="search" placeholder="Search name, Discord ID, server or customer…" aria-label="Search accounts" value="'+esc(filter)+'" data-clear-sel="1"><label class="sort-control">Show<select aria-label="Show accounts" data-token-view data-clear-sel="1">'+views.map(([key,label])=>'<option value="'+key+'" '+(tokenView===key?'selected':'')+'>'+label+' ('+groups[key].length+')</option>').join('')+'</select></label>'+sortControl('tokens')+(['attention','unchecked'].includes(tokenView)&&groups[tokenView].length&&!job.running&&data.emergency?.checks!==false?'<button class="secondary small" data-action="check-tokens" data-scope="'+tokenView+'">Check these '+groups[tokenView].length+'</button>':'')+'</div></div>'+
 (tokenSel.size?selectionBar(rows,all):'')+'<div class="table-wrap"><table class="token-table"><thead><tr><th class="sel-col"><label class="row-check" title="Select all on this page"><input type="checkbox" data-token-all aria-label="Select all"' + (rows.length && rows.every(t=>tokenSel.has(t.id))?' checked':'') + (rows.length && rows.some(t=>tokenSel.has(t.id)) && rows.some(t=>!tokenSel.has(t.id))?' data-indeterminate="1"':'') + '></label></th><th>Account</th><th>Health</th><th>Linked servers</th><th>Controls</th></tr></thead><tbody>'+
 (rows.length?rows.map(t=>'<tr data-token-row="'+t.id+'"'+(tokenSel.has(t.id)?' class="sel"':'')+'><td class="sel-col"><label class="row-check"><input type="checkbox" data-token-pick="'+t.id+'"' + (tokenSel.has(t.id)?' checked':'') + ' aria-label="Select '+esc(t.label)+'"></label></td><td><strong>'+esc(t.label)+'</strong><small>'+esc(t.discord_id||'Discord ID not fetched')+'</small></td><td>'+healthBadge(t)+(t.bot_ready?' <span class="badge ready" title="Authorized: Bumpy’s bot can add this account to servers instantly">⚡ Instant join</span>':'')+'<small>'+(t.last_checked?'Checked '+ago(t.last_checked):t.health==='unchecked'?'':'Never checked')+'</small></td><td>'+(t.assignments.map(a=>'<strong>'+esc(a.discord_name||a.name)+'</strong><small>'+esc(a.customer)+'</small>'+(a.account_status&&a.account_status!=='ready'&&a.account_status!=='untested'?'<small class="token-problem">Problem here: '+esc(a.account_detail||a.account_status)+'</small>':'')).join('')||'No linked servers')+'</td><td><div class="actions"><button class="secondary small" data-action="test-token" data-id="'+t.id+'" '+(data.emergency?.checks===false||t.health==='checking'||job.running?'disabled':'')+'>Check login</button><details class="row-menu"><summary class="secondary small">More</summary><div class="row-menu-items">'+credentialButtons('tokens',t.id)+(data.token_stock?.bot?.ready&&!t.bot_ready?'<button class="secondary small" data-action="bot-link" data-id="'+t.id+'" title="Open this link in the browser where you are logged in to Discord as this account, then press Authorize">Copy instant-join link</button>':'')+'<button class="secondary small" data-action="hold-token" data-id="'+t.id+'">'+(t.quarantined?'Release hold':'Hold')+'</button>'+(!t.assignments.length?'<button class="danger small" data-action="delete-token" data-id="'+t.id+'">Delete</button>':'')+'</div></details></div></td></tr>').join('')
  :'<tr><td colspan="5"><div class="empty"><strong>No accounts here</strong>'+(q?'Try another search.':'Nothing in this group right now.')+'</div></td></tr>')+
 '</tbody></table></div></section>';
}
function activityPage(){return heading('Activity','Confirmed results, attempts, and account changes. Latest 200 events. Sorting applies to these loaded events.',sortControl('activity'))+'<div class="panel"><div class="activity">'+(data.events.length?sortedRows('activity',data.events).map(e=>'<div class="activity-row"><div>'+badge(e.kind)+'</div><div><p>'+esc(e.message)+'</p><small>'+esc(data.servers.find(s=>s.id===e.server_id)?.name||customerName(e.customer_id))+' · '+esc(e.actor)+'</small></div><small>'+date(e.created_at)+'</small></div>').join(''):'<div class="empty">No activity recorded yet.</div>')+'</div></div>';}
const mailLabels={sent:'Accepted',delivered:'Delivered',delivery_delayed:'Delayed',bounced:'Bounced',complained:'Spam complaint',suppressed:'Suppressed',opened:'Opened',clicked:'Clicked',queued:'Queued',sending:'Sending',failed:'Failed',skipped:'Skipped',restricted:'Status access restricted',unavailable:'Status unavailable'};
function emailActivity(box){
 if(!box)return '';
 const stats=[['Accepted',box.sent],['Pending',box.waiting],['Failed',box.failed],['Skipped',box.skipped]];
 const row=r=>{
   const state=r.delivery_event||r.status;
   const retry=r.status==='queued'&&r.tries>0;
   const detail=retry?'Retry '+r.tries+' scheduled for '+date(r.next_at):r.checked_at?'Checked '+ago(r.checked_at):date(r.sent_at||r.created_at);
   return '<li><div><strong>'+esc(r.display_name)+'</strong><p>'+esc(r.subject)+'</p><small>'+esc(detail)+'</small>'+(r.error?'<p class="mail-error">'+esc(r.error)+'</p>':'')+'</div><div><span aria-live="polite" class="mail-result">'+esc(mailLabels[state]||state)+'</span>'+(r.trackable?'<button type="button" class="secondary small" data-action="email-status" data-id="'+esc(r.id)+'">Check status</button>':'')+'</div></li>';
 };
 return '<section class="mail-activity"><h3>Email activity &middot; 7 days</h3><div class="mail-counts">'+stats.map(([label,n])=>'<div><strong>'+Number(n||0)+'</strong>'+label+'</div>').join('')+'</div><p class="help">Accepted means Resend received the message. Check status for the latest delivery event.</p>'+(box.recent?.length?'<ul>'+box.recent.map(row).join('')+'</ul>':'<p class="help">No recent notifications.</p>')+'</section>';
}
async function emailSettings(){
 let st;try{st=await api('/api/settings/email');}catch(e){toast(e.message);return;}
 editor('Email sending',(st.configured?'<p class="help">'+(st.last_error?'<span class="pill">Last error</span> '+esc(st.last_error):st.last_ok?'<span class="pill ok">Working</span> Last email sent: '+ago(st.last_ok).toLowerCase()+'.':'<span class="pill ok">Key saved</span> Send a test to check it.')+'</p>':'<p class="help">Emails go out through Resend. Paste the API key from Resend → API Keys (Sending access).</p>')+
  input('api_key',st.configured?'Resend API key · leave empty to keep the saved one':'Resend API key','','password','autocomplete="off" '+(st.configured?'':'required')+' placeholder="re_…"')+
  '<label class="check-row"><input type="checkbox" name="enabled" '+(st.enabled?'checked':'')+'> Send emails</label>'+
  input('test_to','Send a test email to · optional','','email','autocomplete="email" placeholder="you@example.com"')+
  '<label>Which email to test<select name="test_template"><option value="">Short test message</option>'+Object.entries(st.samples||{}).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label>'+
  (st.samples?'<details class="mail-previews"><summary>Preview email templates</summary><div>'+Object.entries(st.samples).map(([k,v])=>'<a href="/api/settings/email/preview?template='+encodeURIComponent(k)+'" target="_blank" rel="noopener">'+esc(v)+'<span aria-hidden="true">&nearr;</span></a>').join('')+'</div></details>':'')+
  emailActivity(st.outbox)+
  '<p class="help">From <strong>'+esc(st.from.billing)+'</strong> for billing and <strong>'+esc(st.from.notify)+'</strong> for everything else. Replies go to '+esc(st.reply_to)+'. Once sending works, new customers confirm their email before they start.</p>',
  async f=>{const v=await api('/api/settings/email','POST',{api_key:f.api_key||'',enabled:Boolean(f.enabled)});if(f.test_to){await api('/api/settings/email/test','POST',{to:f.test_to,template:f.test_template||''});return {message:'Saved. Test email sent to '+f.test_to+'.'};}return {message:v.enabled?'Email settings saved. Sending is on.':'Email settings saved. Sending is off.'};},'Save');
}
function settingsPage(){
 if(isAdmin())return adminSettingsPage();
 const u=data.user,viewing=data.impersonating,slots=u.slots,
  line=(title,text,control='')=>'<div class="setting-line"><div><h3>'+title+'</h3><p>'+text+'</p></div>'+(control?'<div class="control">'+control+'</div>':'')+'</div>',
  panel=(title,body)=>'<section class="panel"><div class="panel-head"><h2>'+title+'</h2></div><div class="panel-body">'+body+'</div></section>';
 const discord=u.discord_id?line('Discord','<span class="pill ok">Connected</span> '+(u.email?.confirmed&&!u.email.discord_reminders?'Used to sign in. Reminders are off here (see below).':'Bumpy messages you here when a server needs something, and about billing.')):line('Discord','Not connected. Connect it for setup and billing alerts.',viewing?'':'<a class="primary small" href="/api/auth/discord/start?link=1&return_to=%2Fdashboard">Connect Discord</a>');
 const account=panel('Your account',
  line('Name','<strong>'+esc(u.display_name)+'</strong> · shown to people on your team and to our support team.',viewing?'':'<button class="secondary small" data-action="profile-name">Change</button>')+
  discord+
  line('Email',(u.email?.confirmed?'<strong>'+esc(u.email.email)+'</strong> · receipts, renewal reminders and setup updates go here.':'Not added yet. Add it so you never miss a renewal reminder or a server that needs you.'),viewing?'':'<button class="'+(u.email?.confirmed?'secondary':'primary')+' small" data-action="email-change">'+(u.email?.confirmed?'Change':'Add email')+'</button>')+
  (u.discord_id?line('Discord reminders',u.email?.confirmed?(u.email.discord_reminders?'Billing and setup reminders come by email <strong>and</strong> Discord DM.':'Off. Reminders come by email only.'):'Billing and setup reminders come by Discord DM. Add your email to get them by email instead.',viewing||!u.email?.confirmed?'':'<button class="toggle" role="switch" aria-checked="'+Boolean(u.email.discord_reminders)+'" aria-label="Discord reminders" data-action="discord-reminders"><span></span></button>'):'')+
  line('How you sign in',u.has_password?'With your username <strong>'+esc(u.username)+'</strong> and password'+(u.discord_id?', or with Discord.':'.'):'With Discord. Add a password below if you also want to sign in with your username.')+
  (slots?line('Your slots',(slots.total?(slots.used||0)+' of '+slots.total+' in use'+(slots.free?' · <strong>'+slots.free+' free</strong>':''):'No paid slots yet.')+(slots.due_date?' · '+(slots.method==='trial'?'trial until ':'paid until ')+esc(slots.due_date):''),'<button class="secondary small" data-page="billing">Billing</button>'):''));
 const security=panel('Sign-in & security',viewing?'<p class="help">You’re viewing this customer as an admin. Their password and sign-ins stay private.</p>':
  line('Password',u.has_password?'Changing it signs you out on every other device.':'No password yet. You’ll confirm with Discord first.','<button class="secondary small" data-action="password">'+(u.has_password?'Change password':'Set a password')+'</button>')+
  line('Other devices','Signed in on a shared or lost device? Sign it out from here. This browser stays signed in.','<button class="secondary small" data-action="sessions-others">Sign out other devices</button>')+
  line('Sign out','Sign out of this browser.','<button class="secondary small" data-action="logout">Sign out</button>'));
 const view=panel('Dashboard',
  line('Show extra controls on server cards','Show server IDs, account cycling and timing controls directly on each card.','<button class="toggle" role="switch" aria-checked="'+detailed()+'" aria-label="Show every control on server cards" data-action="card-view"><span></span></button>')+
  line('Timing, accounts and spacing','These are set for each server. Open a server and press Settings.','<button class="secondary small" data-page="servers">Open Servers</button>')+
  line('Mods and helpers','Let your mods see your servers without sharing your login.','<button class="secondary small" data-page="team">Team</button>'));
 const help=panel('Good to know',
  line('Why bump accounts look offline','They connect for a bump or a check, then disconnect. They don’t need to stay online between bumps. Activity shows every confirmed bump.')+
  line('Need help?','Our team answers on Discord.','<a class="secondary small" href="'+discordInvite+'" target="_blank" rel="noopener noreferrer">Get support ↗</a>'));
 return heading('Settings','Your account, sign-in and how your dashboard looks.')+'<div class="settings-grid customer-settings">'+account+security+view+help+'</div>';
}
function trialSpotSettings(){
 const t=data.token_stock?.trials;
 if(!isAdmin()||!t)return '';
 const status=t.max===0?'New trials paused':t.open+' available now';
 return '<div class="setting-row"><h3>Free trial spots</h3><p><strong>'+status+'</strong> · Limit '+t.max+' · In use '+t.running+' · Pending '+t.waiting+'</p>'+
  '<p>Each trial includes one bumper and needs two accounts. '+t.free+' accounts are free, with '+t.reserve+' kept in reserve. Spots in use include trials awaiting cleanup.</p>'+
  '<button class="secondary" data-action="trial-spots">Change trial limit</button></div>';
}
function editTrialSpots(){
 const previous=data.token_stock.trials.max;
 editor('Free trial spots',input('max','Maximum simultaneous trials',previous,'number','required min="0" step="1" max="9007199254740991" inputmode="numeric"')+
  '<p class="help">Set 0 to pause new trial requests. Lowering the limit keeps existing trials and pending requests. Available spots also depend on free accounts.</p>',
  async values=>{
   const t=await api('/api/settings/trial-spots','POST',{max:Number(values.max),previous});
   return {message:t.max===0?'New trial requests paused.':'Trial limit saved. '+t.open+' available now.'};
  },'Save limit');
}
const emergencyOptions=[
 ['notice','Maintenance notice','Show a red notice on every customer tab. This only changes the message.'],
 ['replacements','Automatic replacements','Allow automatic account swaps during setup and recovery. Pausing keeps current assignments in place.'],
 ['checks','Pool login checks','Allow Check login, bulk checks and checks on import. Pausing clears the queue and stops new diagnostic login probes. Running setups continue separately.']
];
function accountWarning(){
 const alert=data.account_warning;
 if(!isAdmin()||!alert)return '';
 const paused=[alert.checksPaused?'Login checks':'',alert.replacementsPaused?'Automatic replacements':''].filter(Boolean);
 const count=Number(alert.affected);
 const detail=count>0?count+' '+(count===1?'account had':'accounts had')+' authentication issues in the last 10 minutes.':'No new authentication issues in the last 10 minutes.';
 return '<aside class="bumpy-maintenance" role="status"><span aria-hidden="true">!</span><div><strong>'+ (paused.length?paused.join(' and ')+' paused':'Repeated authentication failures')+'</strong><p>'+esc(detail)+'</p>'+(page==='emergency'?'':'<button class="secondary small" data-page="emergency">Open Emergency Room</button>')+'</div></aside>';
}
function emergencyPage(){
 const flags=data.emergency;
 return heading('Emergency Room','Changes apply immediately across Bumpy and are recorded in Activity.')+
 (!flags?'<div class="panel"><div class="panel-body">Controls unavailable. Refresh to retry.</div></div>':
 emergencyOptions.map(([key,name,description])=>{
 const on=flags[key],notice=key==='notice';
 const label=notice?(on?'Visible':'Hidden'):(on?'On':'Paused');
 const verb=notice?(on?'Hide notice':'Show notice'):(on?'Pause':'Resume');
 return '<section class="panel"><div class="panel-head"><div><h2>'+name+' <span class="badge '+(notice?on?'invalid':'untested':on?'ready':'untested')+'">'+label+'</span></h2><p>'+description+'</p></div><button class="secondary" data-action="emergency-switch" data-id="'+key+'" data-on="'+on+'" aria-label="'+verb+' '+name+'">'+verb+'</button></div></section>';
 }).join('')+'<p class="help">These switches are independent. Hiding the notice leaves both account controls unchanged.</p>'+incidentSummary());
}
function incidentSummary(){
 const r=data.incident_report;
 if(!r)return '';
 return '<section class="panel"><div class="panel-body"><h2>Account protection</h2><p>Three accounts with authentication issues in 10 minutes pause both checks and replacements. An administrator must resume each one.</p><p>'+Number(r.held)+' on hold · Manage holds together in Bump accounts.</p></div></section><section class="panel"><div class="panel-body"><h2>Recent check history</h2>'+
 (r.recent.map(e=>'<p>'+esc(date(e.at))+' · '+esc(e.label)+' · '+esc(e.stage)+' · <strong>'+esc(({invalid:'Credentials rejected',inconclusive:'Needs review',prior_failure:'Earlier failure, cause unknown',ready:'Login succeeded',verification_required:'Verification required',unavailable:'Unavailable'})[e.outcome]||e.outcome)+'</strong></p>').join('')||'<p>No checks recorded yet.</p>')+'</div></section>';
}
function adminSettingsPage(){
 return heading('Settings','Manage your login and service settings.')+(isAdmin()?connectionsPanel():'')+'<div class="settings-grid"><section class="panel"><div class="panel-head"><h2>'+(isAdmin()?'Service settings':'Server settings')+'</h2></div><div class="panel-body">'+
 trialSpotSettings()+
 (isAdmin()?'<div class="setting-row"><h3>Pause or resume all bumps</h3><p>Your saved cooldowns and spacing stay in place.</p><button class="'+(data.worker_enabled?'secondary':'primary')+'" data-action="worker">'+(data.worker_enabled?'Pause bumping':'Resume bumping')+'</button></div>':'')+
 '<div class="setting-row"><h3>Detailed server cards</h3><p>Show every switch and button on each server card. When off, the extra controls are under More.</p><button class="toggle" role="switch" aria-checked="'+detailed()+'" aria-label="Detailed server cards" data-action="card-view"><span></span></button></div>'+
 '<div class="setting-row"><h3>Timing, accounts and spacing</h3><p>Change these next to your servers. Standard and Pro each have their own spacing. Custom commands run independently.</p><button class="secondary" data-page="servers">Open Servers</button></div>'+
 '<div class="setting-row"><h3>Why accounts look offline</h3><p>Accounts connect for a bump or check, then disconnect. They do not need to stay online between bumps. Check Activity for confirmed results.</p></div></div></section>'+
 '<section class="panel"><div class="panel-head"><h2>Your login</h2></div><div class="panel-body"><div class="setting-row"><h3>'+esc(data.user.username)+'</h3><p>Keep your password private. Changing it signs out your other sessions.</p>'+(!data.impersonating?'<button class="secondary" data-action="password">'+(data.user.has_password?'Change password':'Set a password')+'</button>':'<p>Return to your admin dashboard to change your own password.</p>')+'</div><div class="setting-row"><h3>Sign out</h3><p>Sign out when you finish on a shared device.</p><button class="secondary" data-action="logout">Sign out</button></div></div></section></div>';
}
// Admin menu: the same tabs, grouped by what you do with them. Some tabs show a friendlier name than their id.
const ADMIN_NAV=[['TODAY',['overview','notifications','requests']],['CUSTOMERS',['customers','billing']],['BUMPING',['servers','tokens','bots']],['INSIGHTS',['restock','analytics','activity']],['SETUP',['emergency','settings']]];
const NAV_NAMES={emergency:'Emergency Room',tokens:'Bump accounts'};
const navName=p=>NAV_NAMES[p]||p.charAt(0).toUpperCase()+p.slice(1);
// What a person is in the middle of (typing, an open section, the box they're in, scroll) survives a redraw.
// A field the person changed keeps their text unless the page's own value for it changed meanwhile.
let lastPageHtml='';
const uiKey=el=>{if(el.id)return '#'+el.id;const near=el.dataset?.id||el.closest?.('[data-id]')?.dataset.id||'';if(el.name)return el.tagName+':'+el.name+':'+near;
 const tags=Object.entries(el.dataset||{}).map(([k,v])=>k+'='+v).sort().join('&');return tags?el.tagName+':'+tags:el.getAttribute?.('aria-label')?el.tagName+':label:'+el.getAttribute('aria-label')+':'+near:null;};
function saveUi(){
 const fields=[];for(const el of root.querySelectorAll('input,textarea,select')){const k=uiKey(el);if(!k)continue;
  if(el.type==='checkbox'||el.type==='radio'){if(el.checked!==el.defaultChecked)fields.push([k,{checked:el.checked,was:el.defaultChecked}]);}
  else if(el.tagName==='SELECT'){const d=[...el.options].find(o=>o.defaultSelected)?.value??el.options[0]?.value;if(el.value!==d)fields.push([k,{value:el.value,was:d}]);}
  else if(el.value!==el.defaultValue)fields.push([k,{value:el.value,was:el.defaultValue}]);}
 const seen={},open=[];for(const d of root.querySelectorAll('details:not([data-section])')){const t=(d.querySelector('summary')?.textContent||'').trim(),n=seen[t]=(seen[t]||0)+1;open.push([t+'#'+n,d.open]);}
 const a=document.activeElement,focus=a&&root.contains(a)&&uiKey(a)?{key:uiKey(a),start:a.selectionStart,end:a.selectionEnd}:null;
 const scroll=[...root.querySelectorAll('.table-wrap,.lang-pop,[data-keep-scroll]')].map((el,i)=>[i,el.scrollTop,el.scrollLeft]);
 return {fields:new Map(fields),open:new Map(open),focus,scroll,y:window.scrollY};}
function restoreUi(ui){
 for(const el of root.querySelectorAll('input,textarea,select')){const v=ui.fields.get(uiKey(el));if(!v)continue;
  if('checked' in v){if(el.defaultChecked===v.was)el.checked=v.checked;}
  else if(el.tagName==='SELECT'){const d=[...el.options].find(o=>o.defaultSelected)?.value??el.options[0]?.value;if(d===v.was&&[...el.options].some(o=>o.value===v.value))el.value=v.value;}
  else if(el.defaultValue===v.was)el.value=v.value;}
 const seen={};for(const d of root.querySelectorAll('details:not([data-section])')){const t=(d.querySelector('summary')?.textContent||'').trim(),n=seen[t]=(seen[t]||0)+1,o=ui.open.get(t+'#'+n);if(o!==undefined)d.open=o;}
 if(ui.focus){const el=[...root.querySelectorAll('input,textarea,select,button')].find(x=>uiKey(x)===ui.focus.key);if(el){el.focus({preventScroll:true});try{if(ui.focus.start!=null)el.setSelectionRange(ui.focus.start,ui.focus.end);}catch{}}}
 const boxes=[...root.querySelectorAll('.table-wrap,.lang-pop,[data-keep-scroll]')];for(const [i,top,left] of ui.scroll)if(boxes[i]){boxes[i].scrollTop=top;boxes[i].scrollLeft=left;}
 if(Math.abs(window.scrollY-ui.y)>2)window.scrollTo(0,ui.y);}
const PAGE_ICONS = {
 overview:'tiles', notifications:'bell', requests:'inbox', customers:'users', billing:'card',
 emergency:'pulse', servers:'server', tokens:'id', bots:'bot', restock:'mail', analytics:'chart',
 activity:'pulse', settings:'gear', team:'users'
};
function dashboardNav(pages) {
 const groups=isAdmin()?ADMIN_NAV:[['Workspace',pages]];
 const items=groups.map(([label,items])=>'<p class="nav-label nav-group">'+label+'</p>'+items.map(key=>{
   const selected=page===key;
   const count=key==='notifications'&&data.admin_unread?'<span class="nav-count">'+Number(data.admin_unread)+'</span>':'';
   return '<button type="button" data-page="'+key+'"'+(selected?' class="active" aria-current="page"':'')+'>'+ico(PAGE_ICONS[key])+'<span>'+navName(key)+'</span>'+count+'</button>';
 }).join('')).join('');
 return '<aside class="sidebar" id="workspace-menu">'+brand+
  '<nav class="nav'+(isAdmin()?' nav-admin':'')+'" aria-label="Main navigation">'+items+'</nav>'+
  '<div class="sidebar-bottom"><div class="identity"><span class="user-initial" aria-hidden="true">'+profileImage(data.user)+'</span><div>'+esc(data.user.display_name||data.user.username)+'<small>'+(isAdmin()?'Administrator':data.team_view?'Read-only team':'Customer')+'</small></div></div>'+
  '<button class="secondary signout" data-action="logout" aria-label="Sign out" title="Sign out">'+ico('exit')+'</button></div></aside>';
}
function quickNavigation(pages){
 const customer=!isAdmin()&&!data.team_view;
 const shortcuts=customer?['overview','servers','billing','activity','settings']:['overview','servers',isAdmin()?'customers':'activity'];
 return '<div class="quick-tabs'+(customer?' customer-dock':'')+'" role="navigation"  aria-label="Quick navigation">'+shortcuts.filter(key=>pages.includes(key)).map(key=>
   '<button type="button" data-page="'+key+'"'+(key===page?' aria-current="page"':'')+'>'+ico(PAGE_ICONS[key])+'<span>'+esc(customer&&key==='overview'?'Home':navName(key))+'</span></button>'
 ).join('')+'</div>';
}
function dashboardHeader(title,paused,running) {
 const workspace=isAdmin()?'Admin':data.team_view?'Team':'Dashboard';
 return '<header class="topbar"><button type="button" id="menu-trigger" aria-controls="workspace-menu" aria-expanded="false" aria-label="Open navigation">'+ico('menu')+'</button>'+
  '<div class="crumb"><span>'+workspace+'</span>'+ico('chevron')+'<strong>'+title+'</strong></div>'+
  '<div class="topbar-actions"><a class="support-shortcut" href="'+discordInvite+'" target="_blank" rel="noopener noreferrer" aria-label="Discord support"><svg aria-hidden="true" viewBox="0 0 24 24" class="ico" fill="currentColor"><path d="M19.73 5.34a19.7 19.7 0 0 0-4.89-1.52l-.6 1.23a18.3 18.3 0 0 0-4.48 0l-.6-1.23a19.9 19.9 0 0 0-4.9 1.53C1.17 9.95.34 14.43.75 18.85a19.7 19.7 0 0 0 6 3.03l1.23-2.01a12 12 0 0 1-1.9-.92l.46-.36a14.2 14.2 0 0 0 10.92 0l.47.36c-.61.36-1.25.67-1.91.92l1.22 2.01a19.8 19.8 0 0 0 6.01-3.03c.48-5.13-.83-9.57-3.52-13.51ZM8.5 15.98c-1.02 0-1.85-.96-1.85-2.14s.81-2.15 1.85-2.15 1.87.97 1.85 2.15c0 1.18-.81 2.14-1.85 2.14Zm7 0c-1.02 0-1.85-.96-1.85-2.14s.81-2.15 1.85-2.15 1.87.97 1.85 2.15-.81 2.14-1.85 2.14Z"/></svg><span>Discord support</span></a>'+
  '<span class="live-tag"><span class="dot '+(running&&!paused?'live':'')+'"></span>'+(paused?'Service paused':running?'Service running':'Offline')+'</span>'+accountMenu()+'</div></header>';
}
const compactNav=matchMedia('(max-width: 900px)');
function showNavigation(open, focus=false) {
 const trigger=root.querySelector('#menu-trigger'),side=root.querySelector('#workspace-menu');
 if(!side||!trigger)return;
 open=Boolean(open&&compactNav.matches);
 side.classList.toggle('menu-open',open);
 trigger.setAttribute('aria-expanded',String(open));
 trigger.setAttribute('aria-label',open?'Close navigation':'Open navigation');
 if(focus)(open?side.querySelector('[aria-current]'):trigger)?.focus({preventScroll:true});
}
compactNav.addEventListener('change',()=>showNavigation(false));
document.addEventListener('click',event=>{
 const toggle=event.target.closest('#menu-trigger');
 if(toggle)showNavigation(toggle.getAttribute('aria-expanded')!=='true',true);
 else if(!event.target.closest('#workspace-menu')||event.target.closest('[data-page]'))showNavigation(false);
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&root.querySelector('.menu-open'))showNavigation(false,true);
});
document.addEventListener('focusin',event=>{
 if(!event.target.closest('#workspace-menu,#menu-trigger'))showNavigation(false);
});
function captureCards(){
 return new Map([...root.querySelectorAll('[data-card]')].map(card=>[card.dataset.card,{
  progress:card.querySelector('.cs-clock circle:nth-child(2)')?.getAttribute('stroke-dasharray'),
  switches:new Map([...card.querySelectorAll('[role=switch]')].map(b=>[b.getAttribute('aria-label'),b.getAttribute('aria-checked')]))
 }]));
}
function animateCards(before,enter){
 root.querySelectorAll('[data-card]').forEach(card=>{
   const old=before.get(card.dataset.card),arc=card.querySelector('.cs-clock circle:nth-child(2)');
   const to=arc?.getAttribute('stroke-dasharray'),from=old?.progress||'0 100';
   if(to&&to!==from)arc.animate([{strokeDasharray:from},{strokeDasharray:to}],{duration:enter?520:300,easing:'ease-out'});
   if(!old)return;
   card.querySelectorAll('[role=switch]').forEach(b=>{
    const was=old.switches.get(b.getAttribute('aria-label')),now=b.getAttribute('aria-checked');
    if(was&&was!==now)b.querySelector('span')?.animate([{transform:'translateX('+(was==='true'?16:0)+'px)'},{transform:'translateX('+(now==='true'?16:0)+'px)'}],{duration:200,easing:'ease-out'});
   });
 });
}
function render(){
 if(!data)return;
 if(window.EmailGate)EmailGate.check(isAdmin()||data.impersonating||data.team_view?null:data.user,()=>refresh());
 const expanded=new Set([...root.querySelectorAll('details[data-section][open]')].map(x=>x.dataset.section));
 const pages=isAdmin()?ADMIN_NAV.flatMap(g=>g[1]):data.team_view?['overview','servers','activity']:['overview','servers','billing','team','activity','settings'];
 if(!pages.includes(page))page='overview';
 document.body.classList.toggle('team-view-on',Boolean(data.team_view));
 const renderKey=scope+':'+page,enter=lastRenderKey!==renderKey;lastRenderKey=renderKey;
 document.title='Bumpy · '+navName(page)+' · '+(isAdmin()?'Admin':'Customer');
 const title=navName(page), servicePaused=Boolean(data.user.service_paused),running=data.worker_enabled&&data.live_available&&!servicePaused;
 const html='<div class="layout" data-tab="'+page+'">'+dashboardNav(pages)+'<main class="main">'+dashboardHeader(title,servicePaused||Boolean(!isAdmin()&&data.billing?.access?.blocked),running)+quickNavigation(pages)+'<div class="content'+(enter?' page-enter':'')+'">'+
 accountWarning()+
 (!isAdmin()&&data.maintenance_notice!==false?'<aside class="bumpy-maintenance" role="status"><span aria-hidden="true">!</span><div><strong>Maintenance in progress</strong><p>We are investigating account login issues. New setups and account replacements may be delayed. Please wait before adding servers or retrying setup.</p></div></aside>':'')+
 (data.impersonating?'<div class="banner support"><span>Viewing '+esc(data.user.display_name)+'’s customer dashboard. This access is recorded.</span><button class="secondary small" data-action="exit-view">Return to admin</button></div>':'')+(data.team_view?teamBanner():'')+
 (!running?'<div class="banner"><span><strong>'+(servicePaused?'Your service is paused.':data.live_available?'Worker paused.':'Review mode.')+'</strong> '+(servicePaused?'Your dashboard and setups are saved. Contact support to arrange payment or resume service.':'Your data and controls are available. No automatic bumps will be sent.')+'</span>'+(isAdmin()?'<button class="secondary small" data-page="settings">Bumping settings</button>':'')+'</div>':'')+
 (!isAdmin()&&!data.team_view&&['overview','servers'].includes(page)?'<div class="account-notices">'+billingCustomerNotice()+discordNotice()+'</div>':'')+(page==='emergency'&&isAdmin()?emergencyPage():page==='overview'?overview():page==='servers'?heading('Servers','Manage schedules, account rotation, and server activity.',isAdmin()?'<button class="danger" data-action="cleanup-suspended">Bulk clean suspended servers</button>':'')+serverTable():page==='customers'?customerPage():page==='tokens'?tokensPage():page==='bots'?botsPage():page==='requests'?purchasePage():page==='notifications'?adminNotificationsPage():page==='billing'?billingPage():page==='restock'?restockPage():page==='analytics'?analyticsPage():page==='activity'?activityPage():page==='team'?teamPage():settingsPage())+
 (!isAdmin()&&!data.team_view&&['overview','servers'].includes(page)&&!data.servers.some(s=>['blocked','retry','billing_suspended'].includes(s.state))?reviewInvitation():'')+(isAdmin()||data.team_view||page==='billing'&&data.user?.slots?.reactivate?'':'<div class="help-strip"><div><strong>Need a plan or a helping hand?</strong><p>Get more slots, or ask our team for help on Discord.</p></div>'+discordLinks()+'</div>')+'<div class="footer-note"><span>Bumpy · Service dashboard</span><span>Times shown in '+esc(Intl.DateTimeFormat().resolvedOptions().timeZone)+' · Updated '+new Date(data.now).toLocaleTimeString()+'</span></div></div></main></div>';
 // Background refreshes redraw only when something changed; the "Updated" time is set in place.
 const stamp=/ · Updated [^<]*/,core=html.replace(stamp,'');
 if(core===lastPageHtml&&root.querySelector('.layout')){const t=html.match(stamp)?.[0];if(t)for(const el of root.querySelectorAll('.footer-note span'))if(el.textContent.includes(' · Updated '))el.textContent=el.textContent.replace(/ · Updated .*$/,t);return;}
 lastPageHtml=core;const ui=saveUi();
 const nav=root.querySelector('.sidebar .nav'),scroll=nav?.scrollTop||0;
 const wasOpen=Boolean(root.querySelector('.menu-open'));
 const motion=!isAdmin()&&!data.team_view&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const before=motion&&!enter?captureCards():new Map();
 root.innerHTML=html;restoreUi(ui);
 root.querySelectorAll('.weekly i[data-height]').forEach(el=>{
   el.style.height=el.dataset.height+'%';
   if(motion&&enter)el.animate([{transform:'scaleY(0)'},{transform:'scaleY(1)'}],{duration:420,easing:'ease-out'});
 });
 if(motion)animateCards(before,enter);
 if(wasOpen&&!enter)showNavigation(true);
 const nextNav=root.querySelector('.sidebar .nav');
 nextNav.scrollTop=scroll;
 if(enter){
   window.scrollTo(0,0);
   const current=nextNav.querySelector('[aria-current]');
   if(current&&!compactNav.matches){
     const item=current.getBoundingClientRect(),box=nextNav.getBoundingClientRect();
     if(item.bottom>box.bottom)nextNav.scrollTop+=item.bottom-box.bottom+8;
     else if(item.top<box.top)nextNav.scrollTop-=box.top-item.top+8;
   }
 }
 root.querySelectorAll('details[data-section]').forEach(x=>x.open=expanded.has(x.dataset.section));
 bindBilling();
 const customerSearch=document.querySelector('#customer-search');if(customerSearch)customerSearch.oninput=()=>{customerFilter=customerSearch.value;const at=customerSearch.selectionStart;render();const next=document.querySelector('#customer-search');next.focus();next.setSelectionRange(at,at);};
 bindSpacingPreview();
 root.querySelectorAll('[data-schedule]').forEach(button=>button.onclick=()=>{
  const track=root.querySelector('.sg-preview .timing-flow');
  if(track)track.scrollLeft=0;
  spacingPreviewKey=button.dataset.schedule;
  render();
  [...root.querySelectorAll('[data-schedule]')].find(b=>b.dataset.schedule===spacingPreviewKey)?.focus({preventScroll:true});
 });
 const picker=document.querySelector('#spacing-customer');if(picker)picker.onchange=()=>{spacingCustomer=picker.value;render();};
 const mobileFilter=root.querySelector('#cs-mobile-filter');
 if(mobileFilter)mobileFilter.onchange=()=>{serverStatusFilter=mobileFilter.value;render();root.querySelector('#cs-mobile-filter')?.focus({preventScroll:true});};
 const search=document.querySelector('#search');if(search)search.oninput=()=>{filter=search.value;const start=search.selectionStart;render();const next=document.querySelector('#search');next.focus();next.setSelectionRange(start,start);};
}
function input(name,label,value='',type='text',attributes=''){return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attributes+'></label>';}
function check(name,label,value){const animated=['spacing_enabled','delay_enabled'].includes(name);return '<label class="check '+(animated?'animated-switch':'')+'"><input type="checkbox" name="'+name+'" '+(value?'checked':'')+'>'+(animated?'<span class="switch-track" aria-hidden="true"></span>':'')+label+'</label>';}
function editor(title,fields,save,label='Save changes'){
 delete dialog.dataset.diagnostics;delete dialog.dataset.settings;clearTimeout(credentialTimer);credentialRequest++; 
 document.querySelector('#dialog-title').textContent=title;document.querySelector('#cancel-dialog').hidden=false;document.querySelector('#fields').innerHTML=fields;document.querySelector('#form-error').textContent='';
 const button=document.querySelector('#save-dialog');button.textContent=label;button.disabled=false;
 document.querySelector('#editor').onsubmit=async event=>{
  event.preventDefault();button.disabled=true;const values=Object.fromEntries(new FormData(event.target));
  event.target.querySelectorAll('input[type=checkbox]').forEach(el=>values[el.name]=el.checked);
  try{const result=await save(values);if(result?.keepOpen)return;dialog.close();if(data){try{await refresh();}catch{toast('Saved successfully, but the dashboard could not refresh. Reload to see your changes.');return;}}if(result?.running&&result.server_id){openDiagnostics(data.servers.find(s=>s.id===result.server_id));}else toast(result?.message||(result?.running?'Checks started.':data?'Changes saved.':'Password changed. Sign in again.'));}catch(e){document.querySelector('#form-error').textContent=e.message;}finally{button.disabled=false;}
 };
 dialog.showModal();
}
document.querySelector('#close-dialog').onclick=()=>dialog.close();document.querySelector('#cancel-dialog').onclick=()=>dialog.close();
let credentialTimer,credentialRequest=0;
function credentialButtons(resource,id){return isAdmin()?['token','script'].map(format=>'<button type="button" class="secondary small" data-action="copy-credential" data-resource="'+resource+'" data-id="'+id+'" data-format="'+format+'">Copy '+(format==='script'?'login script':'token')+'</button>').join(''):'';}
function bulkCopyTokens(ids){
 if(!ids.length)return;
 dialog.close();
 editor('Copy '+ids.length+' token'+(ids.length===1?'':'s'),input('password','Confirm your admin password','','password','required autocomplete="current-password"')+'<p class="help">This access is recorded. The list clears after 60 seconds or when you close this window.</p>',()=>{},'Continue');
 const request=++credentialRequest,button=document.querySelector('#save-dialog');
 document.querySelector('#editor').onsubmit=async e=>{e.preventDefault();button.disabled=true;const password=e.target.elements.password.value;e.target.elements.password.value='';
  try{const r=await api('/api/credentials/tokens/bulk','POST',{password,ids});if(!dialog.open||credentialRequest!==request)return;
   document.querySelector('#fields').innerHTML='<label>'+r.values.length+' token'+(r.values.length===1?'':'s')+' · one per line'+(r.missing?' ('+r.missing+' no longer in the pool)':'')+'<textarea id="credential-value" readonly rows="'+Math.min(14,Math.max(3,r.values.length+1))+'" autocomplete="off" spellcheck="false"></textarea></label><p class="help">Keep this private. Copy it now; this window closes in 60 seconds.</p>';
   document.querySelector('#credential-value').value=r.values.join('\n');
   button.textContent='Copy to clipboard';document.querySelector('#form-error').textContent='';
   document.querySelector('#editor').onsubmit=async ev=>{ev.preventDefault();const field=document.querySelector('#credential-value');try{await navigator.clipboard.writeText(field.value);field.value='';dialog.close();toast('Copied '+r.values.length+' token'+(r.values.length===1?'':'s')+'. Keep your clipboard private.');}catch{field.focus();field.select();document.querySelector('#form-error').textContent='Clipboard unavailable. Copy the selected text manually.';}};
   credentialTimer=setTimeout(()=>{if(credentialRequest===request){const field=document.querySelector('#credential-value');if(field)field.value='';dialog.close();}},60000);
  }catch(err){if(dialog.open&&credentialRequest===request)document.querySelector('#form-error').textContent=err.message;}finally{button.disabled=false;}
 };
}
function credentialEditor(resource,id,format){
 dialog.close();editor('Copy '+(format==='script'?'login script':'account token'),input('password','Confirm your admin password','','password','required autocomplete="current-password"')+'<p class="help">This access is recorded. The result clears after 60 seconds or when you close this window.</p>',()=>{},'Continue');
 const request=credentialRequest,button=document.querySelector('#save-dialog');
 document.querySelector('#editor').onsubmit=async event=>{event.preventDefault();button.disabled=true;const password=event.target.elements.password.value;event.target.elements.password.value='';try{const result=await api('/api/credentials/'+resource+'/'+id,'POST',{password,format});if(!dialog.open||credentialRequest!==request)return;
 document.querySelector('#fields').innerHTML='<label>Ready to copy<textarea id="credential-value" readonly rows="'+(format==='script'?12:3)+'" autocomplete="off" spellcheck="false"></textarea></label><p class="help">Keep this private. Copy it now; this window closes in 60 seconds.</p>';
 document.querySelector('#credential-value').value=result.value;result.value='';button.textContent='Copy to clipboard';document.querySelector('#form-error').textContent='';
 document.querySelector('#editor').onsubmit=async e=>{e.preventDefault();const field=document.querySelector('#credential-value');try{await navigator.clipboard.writeText(field.value);field.value='';dialog.close();toast('Copied. Keep your clipboard private.');}catch{field.focus();field.select();document.querySelector('#form-error').textContent='Clipboard unavailable. Copy the selected text manually.';}};
 credentialTimer=setTimeout(()=>{if(credentialRequest===request){const field=document.querySelector('#credential-value');if(field)field.value='';dialog.close();}},60000);
 }catch(e){if(dialog.open&&credentialRequest===request)document.querySelector('#form-error').textContent=e.message;}finally{button.disabled=false;}};
}
dialog.addEventListener('close',()=>{if(!dialog.open){credentialRequest++;clearTimeout(credentialTimer);const field=document.querySelector('#credential-value');if(field)field.value='';}});
function timingInputs(c){return input('gap_minutes','Standard spacing · minutes (0 = automatic)',c.gap_minutes||0,'number','required min="0" max="1440" step="0.1"')+input('pro_gap_minutes','Pro spacing · minutes (0 = automatic)',c.pro_gap_minutes||0,'number','required min="0" max="1440" step="0.1"');}
function planSelect(value){const cfg=typeof value==='string'?{bumper_mode:value}:value,mode=cfg.bumper_mode;return presetPicker()+'<label>Bumper type<select name="bumper_mode" id="admin-mode">'+[['disboard','DISBOARD · 120 minutes'],['disboard_pro','DISBOARD Pro · 30 minutes'],['custom','Custom command · Other bots']].map(([v,label])=>'<option value="'+v+'" '+(mode===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label><div id="admin-custom-fields">'+input('application_id','Bot application ID',mode==='custom'?cfg.application_id:'','text','pattern="[0-9]{15,22}"')+input('command_name','Slash command name',mode==='custom'?cfg.command_name:'bump','text','maxlength="98"')+input('interval_minutes','Send every (minutes)',mode==='custom'?cfg.interval_minutes:120,'number','min="15" max="10080" step="1"')+'<p class="help">Custom commands run independently of DISBOARD spacing. Sends are recorded; bot success is not confirmed. Use 1–4 accounts (1 recommended). Changing the command pauses it; test linked accounts before activating.</p></div><p id="admin-pro-help" class="help">Pro requires an active DISBOARD Pro subscription for this server. Actual cooldown replies are respected.</p>';}
function bindAdminMode(){const select=dialog.querySelector('#admin-mode');if(!select)return;const draw=()=>{const custom=select.value==='custom',fields=dialog.querySelector('#admin-custom-fields');fields.hidden=!custom;fields.querySelectorAll('input').forEach(el=>{el.disabled=!custom;el.required=custom;});dialog.querySelector('#admin-pro-help').hidden=select.value!=='disboard_pro';const count=dialog.querySelector('[name=token_count]');if(count){count.min=custom?'1':'0';count.max=custom?'4':'10';if(Number(count.value)>Number(count.max)||Number(count.value)<Number(count.min))count.value='1';}};select.onchange=draw;draw();bindPresets();}

function customerEditor(c){
 if(c)setTimeout(()=>{const box=document.querySelector('#customer-emails');if(!box)return;api('/api/customers/'+c.id+'/emails','GET',undefined,true).then(r=>{if(!box.isConnected)return;box.innerHTML='<p class="help"><strong>Email:</strong> '+(r.email.confirmed?esc(r.email.email)+' · confirmed'+(r.email.discord_reminders?'':' · Discord reminders off'):'none yet')+'</p>'+(r.emails.length?'<ul class="help email-log">'+r.emails.map(m=>'<li>'+(m.status==='sent'?'✓':m.status==='failed'?'⚠️':m.status==='skipped'?'–':'…')+' '+esc(m.subject)+' · '+ago(m.created_at)+(m.error?' · '+esc(m.error):'')+'</li>').join('')+'</ul>':'<p class="help">No emails sent yet.</p>');}).catch(()=>{box.textContent='';});},0);
 editor(c?'Edit customer':'New customer',(c?'<div id="customer-emails" class="customer-emails"><p class="help">Loading email…</p></div>':'')+input('display_name','Display name',c?.display_name||'','text','required maxlength="100"')+input('username','Username',c?.username||'','text','required pattern="[a-zA-Z0-9_.-]+" maxlength="64"')+
 (isAdmin()?'<label>Default server cards<select name="customer_mode"><option value="regular" '+(c?.customer_mode!=='advanced'?'selected':'')+'>Simple</option><option value="advanced" '+(c?.customer_mode==='advanced'?'selected':'')+'>Detailed</option></select></label>'+input('server_slots','Total purchased slots (includes existing setups)',c?.server_slots||Math.max(3,data.servers.filter(s=>s.customer_id===c?.id).length),'number','required min="1" max="100"'):'')+
 input('discord_id','Discord user ID (optional)',c?.discord_id||'','text','pattern="[0-9]{15,22}"')+
 input('password',c?'New password (leave blank to keep)':'Password','','password',(c?'':'required ')+'minlength="12" maxlength="256" autocomplete="new-password"')+
 (isAdmin()?input('extra_spacing_limit','Maximum extra spacing groups (0 = none)',c?.extra_spacing_limit??11,'number','required min="0" max="49"')+'<p class="help">The default is 12 total groups (main group + 11 extra), regardless of server count. Reducing this limit merges excess groups into their main group.</p>':'')+(c?timingInputs(c)+check('active','Customer access enabled',c.active)+'<button type="button" class="danger small" data-action="delete-customer" data-id="'+c.id+'">Delete customer and their servers</button><button type="button" class="danger small" data-action="delete-customer-servers" data-id="'+c.id+'">Delete all customer servers</button>':''),
 values=>{values.extra_spacing_limit=Number(values.extra_spacing_limit);values.server_slots=Number(values.server_slots);if(c){values.gap_minutes=Number(values.gap_minutes);values.pro_gap_minutes=Number(values.pro_gap_minutes);if(!values.password)delete values.password;}return api('/api/customers'+(c?'/'+c.id:''),c?'PATCH':'POST',values);});
}


function accountChoice(allowNone=false){return '<label>Account source<select name="account_source"><option value="pool">Assign from pool</option><option value="manual">Paste tokens manually</option>'+(allowNone?'<option value="none">Add accounts later</option>':'')+'</select></label><div data-account-pool>'+input('token_count','Accounts from pool',1,'number','required min="1" max="10"')+'</div><div data-account-manual hidden><label>Account tokens · one per line<textarea name="tokens" rows="4" autocomplete="off" spellcheck="false" maxlength="22000"></textarea></label></div><p class="help">Accounts are saved with this setup, including drafts. They must join the server before Check & start.</p>';}
function bindAccountChoice(){const select=dialog.querySelector('[name=account_source]');if(!select)return;const sync=()=>{for(const kind of ['pool','manual']){const box=dialog.querySelector('[data-account-'+kind+']');if(box){box.hidden=select.value!==kind;box.querySelectorAll('input,textarea,select').forEach(e=>{e.disabled=box.hidden;e.required=!box.hidden;});}}};select.onchange=sync;sync();}

function advancedEditor(server=null){
 dialog.close();let mode=server?.bumper_mode||'disboard',drafts=(server?.accounts||[]).map(a=>({id:a.id,label:a.display_name||a.username||a.label,token:''}));
 while(drafts.length<3)drafts.push({token:''});
 const fields='<div class="setup-steps"><span>1 · Server</span><span>2 · Accounts</span><span>3 · Check & activate</span></div>'+input('name','Server label (optional)',server?.label||server?.name||'')+input('guild_id','Discord server ID',server?.guild_id||'','text','required pattern="[0-9]{15,22}"')+input('channel_id','Channel ID',server?.channel_id||'','text',(server?'readonly ':'')+'required pattern="[0-9]{15,22}"')+
 presetPicker()+'<label>Bumper type<select name="bumper_mode" id="setup-mode"><option value="disboard" '+(mode==='disboard'?'selected':'')+'>DISBOARD · 120 minutes</option><option value="disboard_pro" '+(mode==='disboard_pro'?'selected':'')+'>DISBOARD Pro · 30 minutes</option><option value="custom" '+(mode==='custom'?'selected':'')+'>Custom command · Other bots</option></select></label><div id="custom-command-fields">'+input('application_id','Bot application ID',server?.bumper_mode==='custom'?server.application_id:'','text','pattern="[0-9]{15,22}"')+input('command_name','Slash command name',server?.bumper_mode==='custom'?server.command_name:'bump','text','maxlength="98"')+input('interval_minutes','Send every (minutes)',server?.bumper_mode==='custom'?server.interval_minutes:120,'number','min="15" max="10080"')+'<p class="help">Custom mode records when a command is sent, not whether the bot completes it. It uses its own interval and does not affect DISBOARD spacing. Commands with required arguments are not supported.</p></div>'+
 (hasAdminAccess()?'<label>Account source<select name="account_source"><option value="manual">Paste / keep account tokens</option><option value="pool">Assign new accounts from pool</option>'+(!server?'<option value="none">Add accounts later · draft only</option>':'')+'</select></label><p class="help">Pool selection replaces the accounts in this setup when editing.</p>':'')+'<label id="setup-count-label">Number of accounts<select id="setup-count" aria-label="Number of accounts"><option value="2">2 accounts</option><option value="3" selected>3 accounts — recommended</option><option value="4">4 accounts</option></select></label><p class="help" id="account-guidance"></p><div id="setup-tokens"></div><p class="help">Tokens are encrypted and hidden from customer dashboards. Save first, then use Check setup. DISBOARD needs two healthy accounts; custom commands need one. Any additional account issues remain visible.</p>';
 let savedId;const counts={disboard_pro:server?.bumper_mode==='disboard_pro'?(server.accounts.length||3):3,disboard:server?.bumper_mode==='disboard'?(server.accounts.length||3):3,custom:server?.bumper_mode==='custom'?(server.accounts.length||1):1};
 editor(server?'Edit server setup':'Set up a server',fields,async values=>{
  capture();const count=Number(document.querySelector('#setup-count').value);
  const result=await api('/api/advanced/servers'+(server?'/'+server.id:''),'POST',{...values,customer_id:data.user.id,interval_minutes:Number(values.interval_minutes),token_count:count,accounts:drafts.slice(0,count).map(a=>({id:a.id,token:a.token}))});savedId=result.id;
 },'Save setup');
 const original=document.querySelector('#editor').onsubmit;document.querySelector('#editor').onsubmit=async e=>{await original(e);if(savedId&&!dialog.open){advancedManage(data.servers.find(s=>s.id===savedId));savedId=null;}};
 const countSelect=document.querySelector('#setup-count');countSelect.value=String(counts[mode]);
 function capture(){document.querySelectorAll('[data-token-slot]').forEach(el=>{drafts[Number(el.dataset.tokenSlot)].token=el.value;});}
 function draw(){
  const custom=mode==='custom',count=counts[mode],customFields=document.querySelector('#custom-command-fields');customFields.hidden=!custom;customFields.querySelectorAll('input').forEach(el=>{el.disabled=!custom;el.required=custom;});document.querySelector('#setup-count-label').hidden=false;countSelect.innerHTML=(custom?[1,2,3,4]:[2,3,4]).map(n=>'<option value="'+n+'" '+(n===count?'selected':'')+'>'+n+' account'+(n===1?'':'s')+(n===(custom?1:3)?' — recommended':'')+'</option>').join('');
  document.querySelector('#account-guidance').textContent=custom?'Custom mode supports 1–4 accounts. One is recommended; multiple accounts rotate after successful sends. You can reuse tokens assigned to your customer profile.':(mode==='disboard_pro'?'Requires an active DISBOARD Pro subscription on this server. Selecting Pro does not purchase it. ':'')+'Use 2–4 different accounts for cycling. We recommend 3. Accounts can also be shared with your other bumper setups. Each account must join your server.';
  while(drafts.length<count)drafts.push({token:''});
  const fromPool=dialog.querySelector('[name=account_source]')?.value&&dialog.querySelector('[name=account_source]').value!=='manual';document.querySelector('#setup-tokens').hidden=fromPool;document.querySelector('#setup-tokens').innerHTML=drafts.slice(0,count).map((a,i)=>'<label>Account '+(i+1)+(a.id?' · '+esc(a.label):'')+'<input type="password" data-token-slot="'+i+'" autocomplete="off" maxlength="2048" '+(fromPool?'disabled':!a.id?'required':'')+' placeholder="'+(a.id?'Leave blank to keep saved token':'Paste account token')+'" value="'+esc(a.token)+'"></label>').join('');
 }
 countSelect.onchange=()=>{capture();counts[mode]=Number(countSelect.value);draw();};document.querySelector('#setup-mode').onchange=e=>{capture();mode=e.target.value;draw();};draw();bindPresets();const source=dialog.querySelector('[name=account_source]');if(source){if(!server){source.value='pool';draw();}source.onchange=()=>{capture();draw();};}
}
function advancedManage(server){
 if(!server)return;dialog.close();const custom=server.bumper_mode==='custom';
 editor('Setup · '+server.name,'<p class="help">'+(custom?'Custom /'+esc(server.command_name)+' · every '+server.interval_minutes+' minutes. A sent command is not a confirmed bump.':esc(modeLabel(server))+' · 2–4 accounts with cycling. Spacing is shared only with servers on the same plan.')+'</p><div class="setup-status">'+esc(server.detail||'Setup is ready.')+'</div><div class="account-list">'+server.accounts.map(a=>'<div class="account-card">'+identityImage(a.avatar_url,a.username||a.label,'account-avatar')+'<div class="grow"><strong>'+esc(a.display_name||a.username||a.label)+'</strong>'+badge(a.status)+'<small>'+esc(a.detail||'Run Check setup to verify this account.')+'</small></div>'+credentialButtons('accounts',a.id)+(hasAdminAccess()&&a.status==='verification_required'?'<button type="button" class="secondary" data-action="verification-recheck" data-id="'+a.id+'">Verification completed · unlock recheck</button>':'')+'</div>').join('')+'</div><div class="actions"><button type="button" class="secondary" data-action="advanced-edit" data-id="'+server.id+'">Edit setup</button><button type="button" class="secondary" data-action="advanced-check" data-id="'+server.id+'" '+(server.checking||server.lease_until>Date.now()?'disabled':'')+'>Check setup</button><button type="button" class="primary" data-action="advanced-activate" data-id="'+server.id+'" '+(!server.can_activate||server.active||server.checking?'disabled':'')+'>'+(server.active?'Active':'Activate')+'</button><button type="button" class="danger" data-action="delete-server" data-id="'+server.id+'">Remove setup</button></div><p class="help">Changing a setup pauses it and requires new checks. Removing it frees this setup slot. Shared accounts stay linked to other setups; service tokens return to the pool only after their last link is removed.</p>'+(!custom?'<div class="row-fields">'+input('delay_min','Minimum extra delay (seconds)',server.delay_min,'number','required min="0" max="3600"')+input('delay_max','Maximum extra delay (seconds)',server.delay_max,'number','required min="0" max="3600"')+'</div>':'') ,v=>custom?Promise.resolve():api('/api/servers/'+server.id,'PATCH',{delay_min:Number(v.delay_min),delay_max:Number(v.delay_max)}),custom?'Done':'Save timing');
}

function serverEditor(s){
 const accounts=sortedRows('accounts',s.accounts).map(a=>'<div class="account-card" data-account-id="'+esc(a.id)+'">'+identityImage(a.avatar_url,a.username||a.label,'account-avatar')+'<div class="grow"><strong>'+esc(a.display_name||a.username||a.label)+'</strong><small>@'+esc(a.username||a.label)+'</small><small>ID: '+esc(a.discord_id||'Not fetched yet')+'</small><small>'+esc(a.status)+(a.detail?' · '+esc(a.detail):'')+'</small></div>'+(isAdmin()?'<div class="actions">'+credentialButtons('accounts',a.id)+'<button type="button" class="secondary small" data-action="test-account" data-id="'+a.id+'">Test</button><button type="button" class="danger small" data-action="delete-account" data-id="'+a.id+'">Remove</button></div>':'')+'</div>').join('');
 editor('Manage '+s.name,(s.detail?'<p class="form-description">'+esc(s.detail)+'</p>':'')+
 (isAdmin()?input('name','Your server label',s.label||s.name,'text','required')+input('guild_id','Discord server ID',s.guild_id,'text','required pattern="[0-9]{15,22}"')+input('channel_id','Bump channel ID',s.channel_id,'text','required pattern="[0-9]{15,22}"')+'<p class="help">Changing either ID saves the setup paused. Run the Health check afterward.</p>'+planSelect(s):'')+
 '<p class="help">Server ID: '+esc(s.guild_id)+'<br>Channel ID: '+esc(s.channel_id)+'</p>'+check('active','Bumping enabled',s.active)+check('cycling','Rotate accounts after confirmed bumps',s.cycling)+
 '<p class="help">Cycling requires two accounts. New servers default to 62–300 seconds. Extra delay is added after the server’s cooldown and never shortens customer spacing.</p><div class="row-fields">'+input('delay_min','Minimum extra delay (seconds)',s.delay_min,'number','required min="0" max="3600"')+input('delay_max','Maximum extra delay (seconds)',s.delay_max,'number','required min="0" max="3600"')+'</div><h3>Linked accounts</h3>'+sortControl('accounts')+'<div class="account-list">'+(accounts||'<p class="help">No accounts linked yet.</p>')+'</div>'+
 (isAdmin()?'<div class="actions"><button type="button" class="secondary small" data-action="add-account" data-id="'+s.id+'">+ Add account</button><button type="button" class="secondary small" data-action="assign-tokens" data-id="'+s.id+'">Assign from pool</button><button type="button" class="danger small" data-action="delete-server" data-id="'+s.id+'">Delete server</button></div>':''),
 async values=>{const changed=isAdmin()&&(values.guild_id!==s.guild_id||values.channel_id!==s.channel_id);if(changed)await api('/api/servers/'+s.id+'/setup-details','POST',{guild_id:values.guild_id,channel_id:values.channel_id,name:values.name});const {guild_id,channel_id,...settings}=values;if(!settings.preset_id&&settings.bumper_mode===s.bumper_mode&&(s.bumper_mode!=='custom'||(settings.application_id===s.application_id&&settings.command_name===s.command_name&&Number(settings.interval_minutes)===s.interval_minutes))){for(const k of ['bumper_mode','application_id','command_name','interval_minutes'])delete settings[k];}try{await api('/api/servers/'+s.id,'PATCH',{...settings,...(changed?{active:false}:{}),delay_min:Number(values.delay_min),delay_max:Number(values.delay_max)});}catch(e){if(changed)throw new Error('IDs saved and setup paused. Other settings need attention: '+e.message);throw e;}});
 bindAdminMode();
 const sorter=dialog.querySelector('[data-sort=accounts]');sorter.onchange=()=>{saveSort(sorter);const list=dialog.querySelector('.account-list'),cards=new Map([...list.children].map(el=>[el.dataset.accountId,el]));for(const account of sortedRows('accounts',s.accounts))list.append(cards.get(account.id));};
}
root.addEventListener('click',event=>handle(event).catch(e=>toast(e.message)));
dialog.addEventListener('click',event=>{const a=event.target.closest('[data-action]')?.dataset.action;if(dialog.dataset.settings&&a&&!['toggle-server','toggle-timing'].includes(a)){delete dialog.dataset.settings;dialog.close();}},true);
dialog.addEventListener('click',event=>handle(event).catch(e=>toast(e.message)));
async function handle(event){
 const el=event.target.closest('button');if(!el)return;
 if(el.dataset.csFilter&&!isAdmin()&&!data.team_view){
   serverStatusFilter=el.dataset.csFilter;
   if(el.hasAttribute('data-clear-search'))filter='';
   render();root.querySelector('[data-cs-filter][aria-pressed="true"]')?.focus({preventScroll:true});return;
 }
 if(isAdmin()&&(el.dataset.queue||el.dataset.qmove)){
   if(el.dataset.queue){queueGroup=el.dataset.queue;queueIndex=0;}
   else queueIndex+=Number(el.dataset.qmove);
   const panel=el.closest('.ac');
   panel.outerHTML=todoPanel();
   root.querySelector('.ac [aria-pressed="true"]')?.focus({preventScroll:true});
   if(el.dataset.qmove)root.querySelector('.ac')?.scrollIntoView({block:'nearest'});
   return;
 }
 if(isAdmin()&&directoryClick(el))return;
 if(el.dataset.teamCopy){try{await navigator.clipboard.writeText(el.dataset.teamCopy);el.textContent='Copied ✓';toast('Invite link copied.');}catch{dialog.querySelector('.team-link input')?.select();toast('Press Ctrl+C to copy the link.');}return;}
 if(el.dataset.copy){await navigator.clipboard.writeText(el.dataset.copy);toast('ID copied.');return;}
 if(data?.overview_only && ((el.dataset.page && el.dataset.page!=='overview') || el.dataset.action==='diagnostics')){
   const serial=++refreshSerial;
   const full=await api('/api/dashboard');
   if(serial!==refreshSerial)return;
   data=full;csrf=data.csrf;
 }
 if(el.dataset.page){
   showNavigation(false);
   if(el.dataset.page==='servers'){listViews.servers.owner='';serverStatusFilter=el.dataset.csTarget||'all';}
   page=el.dataset.page;filter='';render();
   const heading=root.querySelector('.content h1')||root.querySelector('.content');
   if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
   return;
 }
 const action=el.dataset.action,id=el.dataset.id;if(!action)return;
 if(action==='emergency-switch'&&isAdmin()){
   const expected=el.dataset.on==='true',name=emergencyOptions.find(row=>row[0]===id)?.[1];
   if(!name)return;
   if(!expected&&id!=='notice'){
     if(window.prompt('Type RESUME to enable '+name+'.')!=='RESUME')return;
   }else if(!window.confirm(el.textContent+' — '+name+'? This applies to all customers.'))return;
   el.disabled=true;
   try{
     await api('/api/admin/emergency','POST',{key:id,on:!expected,expected,reviewed:!expected});
     toast(name+(expected?' turned off.':' turned on.'));
   }finally{el.disabled=false;await refresh();}
   return;
 }
 if(action==='analytics-refresh'&&isAdmin()){
   analyticsError='';if(websiteStats)websiteStats.loaded=0;render();return;
 }
 if(action==='team-exit'){setTeam('');page='overview';await refresh();toast('Back to your own account.');return;}
 if(action==='team-open'){setTeam(id);page='overview';dialog.close();await refresh();toast('Viewing '+(data.team_view?.owner_name||'their')+'’s servers. View only.');return;}
 if(data?.team_view&&!['refresh','card-view','logout'].includes(action)){toast('View only. Ask '+data.team_view.owner_name+' to make changes.');return;}
 if(action.startsWith('team-')){await teamAction(action,id,el);return;}
 if(action.startsWith('purchase-')){await purchaseAction(action,id);return;}
 if(action.startsWith('bots-')){await botsAction(action,id);return;}
 if(await billingAction(action,id,el))return;
 if(action==='setup-rejoin'){editor('Invite accounts back',input('invite','Server invite link','','text','required maxlength="180" placeholder="discord.gg/your-server"')+'<p class="help">Bumpy uses it to identify the server and add the removed accounts back. An invite that never expires works best. If the accounts were banned, unban them first.</p>',async v=>{const r=await api('/api/servers/'+id+'/rejoin','POST',v);await refresh();toast('Invite saved. Bumpy’s bot is adding '+(r.accounts===1?'the account':'the accounts')+' back now.');},'Send invite');return;}
 if(action==='setup-invite'){editor('Invite link',input('invite','Server invite link','','text','required maxlength="180" placeholder="discord.gg/your-server"')+'<p class="help">Bumpy uses it to identify the server and add the bump accounts. An invite that never expires works best.</p>',async v=>{await api('/api/servers/'+id+'/invite','POST',v);await refresh();toast('Invite saved. Bumpy’s bot is adding the accounts now.');},'Save invite');return;}
 if(action==='move-server'){const server=data.servers.find(x=>x.id===id);editor('Move to another server · '+server.name,'<p class="help">Paste an invite to the new server. Bumpy’s bot adds the bump accounts there; bumping continues on the current server until they have joined. Then the accounts leave the old server, Bumpy finds the bump channel on the new one, checks access and starts. Your settings, timing and plan stay the same.</p>'+input('invite','New server invite link','','text','required maxlength="180" placeholder="discord.gg/new-server"'),async v=>{const r=await api('/api/servers/'+id+'/move','POST',v);await refresh();toast('Move started. '+(r.joins||0)+' account'+(r.joins===1?'':'s')+' will be added to the new server.');},'Start move');return;}
 if(action==='joins-approved'){el.disabled=true;try{const r=await api('/api/servers/'+id+'/approved','POST',{});await refresh();toast(r.joined?(r.joined===1?'A bump account':r.joined+' bump accounts')+' joined. Setup continues by itself.':'Not approved yet. Approve them in Join Requests, then try again.');}catch(e){toast(e.message);}finally{el.disabled=false;}return;}
if(action==='move-cancel'){if(!confirm('Cancel the move? Bumping stays on the current server.'))return;el.disabled=true;try{await api('/api/servers/'+id+'/move-cancel','POST',{});await refresh();toast('Move cancelled.');}finally{el.disabled=false;}return;}
 if(action==='swap-account'){if(!confirm('Replace this account with a fresh one from the pool? The new account gets a join task in #for-portal; the old one leaves this server and returns to the pool if its login still works.'))return;el.disabled=true;try{const r=await api('/api/servers/'+el.dataset.server+'/replace-account','POST',{account_id:id});dialog.close();await refresh();toast('Replaced with '+r.account+'. '+(r.join_task?'Join task sent to #for-portal.':'An invite is needed first; see the setup steps on the card.'));}finally{el.disabled=false;}return;}
 if(action==='bulk-hold'||action==='bulk-release'||action==='bulk-check'){el.disabled=true;try{const ids=[...tokenSel];const r=await api('/api/tokens/bulk','POST',{ids,action:action==='bulk-hold'?'hold':action==='bulk-release'?'release':'check'});const reasons=Object.entries(r.skipped||{}).map(([k,n])=>n+' '+({checking:'being checked',missing:'already gone',in_use:'in use'}[k]||k));toast(r.processed+(action==='bulk-check'?' login check'+(r.processed===1?'':'s')+' queued':action==='bulk-hold'?' held':' released')+(reasons.length?' · skipped: '+reasons.join(', '):'')+'.');if(action!=='bulk-check')tokenClearSelection();await refresh();}catch(e){toast(e.message||'That did not work.');}finally{el.disabled=false;}return;}
 if(action==='bulk-copy-tokens'){bulkCopyTokens([...tokenSel]);return;}
 if(action==='bulk-authorize-link'){const r=await api('/api/tokens/bot-link-any','POST',{});try{await navigator.clipboard.writeText(r.url);toast('One authorize link covers every selected account. Bookmark it, then open while logged in as each account.');}catch{prompt('Copy this link:',r.url);}return;}
 if(action==='clear-selection'){tokenClearSelection();render();return;}
 if(action==='delete'&&tokenSel.size){const picked=(data.tokens||[]).filter(t=>tokenSel.has(t.id)&&!t.assignments.length),n=picked.length;if(!n){toast('Nothing to delete: selected accounts are in use.');return;}editor('Delete '+n+' token'+(n===1?'':'s'),'<p>This permanently removes '+n+' unused token'+(n===1?'':'s')+' from the pool.</p>'+input('confirmation','Type DELETE to confirm','','text','required pattern="DELETE"'),async()=>{const r=await api('/api/tokens/bulk','POST',{ids:picked.map(t=>t.id),action:'delete'});const reasons=Object.entries(r.skipped||{}).map(([k,n])=>n+' '+({in_use:'in use',checking:'being checked'}[k]||k));toast(r.processed+' deleted'+(reasons.length?' · skipped: '+reasons.join(', '):'')+'.');tokenClearSelection();await refresh();});return;}
 if(action==='check-tokens'){el.disabled=true;try{const r=await api('/api/tokens/check','POST',{scope:el.dataset.scope});await refresh();toast(r.total?'Checking '+r.total+' account logins. This runs in the background.':'Nothing to check.');}finally{el.disabled=false;}return;}
 if(action==='remove-dead'){const n=(data.tokens||[]).filter(t=>t.status==='invalid'&&!t.quarantined&&!t.assignments.length).length;if(!confirm('Remove '+n+' account'+(n===1?'':'s')+' marked as login failed from the pool? Only accounts whose login failed and that no server uses are removed.'))return;el.disabled=true;try{const r=await api('/api/tokens/remove-dead','POST',{});await refresh();toast(r.removed+' account'+(r.removed===1?'':'s')+' removed.');}finally{el.disabled=false;}return;}
 if(action==='pause-service'){const c=data.customers.find(c=>c.id===id);editor(c.service_paused?'Resume service · '+c.display_name:'Pause service · '+c.display_name,'<p>'+ (c.service_paused?'Resume this customer’s enabled servers. Normal cooldowns, spacing and account checks still apply.':'Stop new bumps for every server belonging to this customer. They can still sign in and see a service-paused notice. An already-submitted command may finish.')+'</p>',()=>api('/api/customers/'+id,'PATCH',{service_paused:!c.service_paused}),c.service_paused?'Resume service':'Pause service');return;}
 if(action==='new-group'||action==='rename-group'){const c=data.customers.find(c=>c.id===id),g=c.spacing.groups.find(g=>g.id===(el.dataset.group||''));editor(action==='new-group'?'Create spacing group':'Rename spacing group',input('name','Group name',action==='new-group'?'':g.name,'text','required maxlength="40"'),v=>api('/api/customers/'+id+'/spacing','POST',{action:action==='new-group'?'create':'rename',group_id:el.dataset.group||'',name:v.name}));return;}
 if(action==='delete-group'){editor('Remove spacing group','<p>Move every server in this group back to the main group. Their cooldowns and history will be preserved.</p>',()=>api('/api/customers/'+id+'/spacing','POST',{action:'delete',group_id:el.dataset.group}),'Move & remove');return;}
 if(action==='custom-plan'){const s=data.servers.find(s=>s.id===id),plans=(data.presets||[]).filter(p=>p.application_id===s.application_id&&p.command_name===s.command_name);editor('Command plan · '+s.name,(plans.length?'<label>Listing plan<select name="preset_id" id="command-plan"><option value="">Custom interval</option>'+plans.map(p=>'<option value="'+p.id+'">'+esc(p.name)+' · '+p.interval_minutes+' minutes</option>').join('')+'</select></label>':'')+input('interval_minutes','Interval · minutes',s.interval_minutes,'number','required min="15" max="10080"')+check('subscription_acknowledged','I have the subscription required for my selected plan',false)+'<p class="help">A Bumpy plan does not include a listing-service subscription. Your next send is recalculated from the last successful send. Random delay, reported cooldowns and retry waits are preserved. Custom mode tracks sends, not the bot’s success response.</p>',v=>api('/api/servers/'+id+'/custom-plan','POST',{...v,interval_minutes:Number(v.interval_minutes)}));const sel=dialog.querySelector('#command-plan');if(sel){sel.value=plans.find(p=>p.interval_minutes===s.interval_minutes)?.id||'';}if(sel)sel.onchange=()=>{const p=plans.find(p=>p.id===sel.value);if(p)dialog.querySelector('[name=interval_minutes]').value=p.interval_minutes;};return;}
 if(action==='toggle-timing'){const s=data.servers.find(s=>s.id===id),field=el.dataset.field;el.disabled=true;try{await api('/api/servers/'+id+'/timing','POST',{[field]:!Boolean(s[field])});await refresh();refreshSettings();}finally{el.disabled=false;}return;}
 if(action==='server-settings'){serverSettings(data.servers.find(s=>s.id===id));return;}
 if(action==='remove-server'){const s=data.servers.find(v=>v.id===id);editor('Remove '+s.name+'?','<p class="form-description">Bumpy stops bumping this server. Its bump accounts leave your Discord server, and the slot becomes free for another server. This cannot be undone.</p>'+input('confirmation','Type REMOVE to confirm','','text','required pattern="REMOVE" autocomplete="off"'),async()=>{await api('/api/servers/'+id,'DELETE',{leave_guilds:true});return {message:'Server removed. Your slot is free again.'};},'Remove server');return;}
 if(action==='server-timing'){const s=data.servers.find(s=>s.id===id),c=data.customers.find(c=>c.id===s.customer_id);editor('Timing · '+s.name,(s.bumper_mode!=='custom'?'<label>Spacing group<select name="spacing_group_id">'+c.spacing.groups.map(g=>'<option value="'+esc(g.id)+'" '+(g.id===(s.spacing_group_id||'')?'selected':'')+'>'+esc(g.name)+'</option>').join('')+'</select></label><p class="help">Turn spacing off to let this server follow its own cooldown. Move it to another group to share that group’s rhythm.</p>':'<p class="help">Custom commands run independently of spacing groups.</p>')+'<div class="row-fields">'+input('delay_min','Minimum delay · seconds',s.delay_min,'number','required min="0" max="3600"')+input('delay_max','Maximum delay · seconds',s.delay_max,'number','required min="0" max="3600"')+'</div><p class="help">An extra wait is chosen after each successful '+(s.bumper_mode==='custom'?'send':'bump')+'. New '+(s.bumper_mode==='custom'?'custom setups use 30–160':'DISBOARD setups use 62–300')+' seconds. Changes apply to the next cycle; a wait already scheduled stays in place.</p>',v=>api('/api/servers/'+id+'/timing','POST',{...v,delay_min:Number(v.delay_min),delay_max:Number(v.delay_max)}),'Save timing');return;}
 if(action==='admin-server'){const server=data.servers.find(s=>s.id===id);editor('Admin settings · '+server.name,'<p class="help">Repair accounts or move this setup. Account replacements pause bumping until checks pass. Cooldowns and confirmed history are preserved.</p><div class="actions"><button type="button" class="secondary" data-action="change-channel" data-id="'+id+'">Change channel (verified)</button><button type="button" class="secondary" data-action="transfer-server" data-id="'+id+'">Transfer to customer</button><button type="button" class="secondary" data-action="add-account" data-id="'+id+'">Add accounts · manual / pool</button></div><h3>Replace an account</h3>'+server.accounts.map(a=>'<div class="account-card"><strong>'+esc(a.username||a.label)+'</strong><button type="button" class="secondary small" data-action="replace-account" data-id="'+a.id+'">Replace token</button></div>').join('')+'<div class="actions"><button type="button" class="primary" data-action="diagnostics" data-id="'+id+'">Check & start</button></div>',()=>{},'Close');return;}
 if(action==='replace-account'){const pool=await api('/api/available-accounts');editor('Replace account', '<label>Account source<select name="account_source"><option value="pool">From the pool · Bumpy’s bot joins it</option><option value="manual">Paste a token that is already in the server</option></select></label><div data-account-manual hidden>'+input('token','New account token','','password','required autocomplete="off"')+'</div><div data-account-pool><label>Available account<select name="token_id">'+pool.accounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.label||a.discord_id||a.id)+'</option>').join('')+'</select></label></div><p class="help">From the pool: a join task goes to #for-portal; the old account leaves this server and returns to the pool if its login still works. Bumping resumes after the new account has joined and checks pass.</p>',async v=>{const r=await api('/api/accounts/'+id+'/replace','POST',v);if(r.account)toast('Replaced with '+r.account+'. '+(r.join_task?'Join task sent to #for-portal.':'An invite is needed first; see the setup steps on the card.'));},'Replace');bindAccountChoice();return;}
 if(action==='transfer-server'){const server=data.servers.find(s=>s.id===id);const all=await api('/api/dashboard');editor('Transfer · '+server.name,'<label>Destination customer<select name="customer_id" required>'+all.customers.filter(c=>c.id!==server.customer_id).map(c=>'<option value="'+c.id+'">'+esc(c.display_name+' (@'+c.username+')')+'</option>').join('')+'</select></label>'+check('all_customer_servers','Move all servers belonging to this customer (needed for shared accounts)',false)+'<p class="help">Moved setups are paused for review. Their accounts, confirmations and cooldowns stay intact. Advanced customers must have enough slots. Accounts cannot remain shared across different customers.</p>',v=>api('/api/servers/'+id+'/transfer','POST',v),'Transfer & pause');return;}
 if(action==='copy-credential'){credentialEditor(el.dataset.resource,id,el.dataset.format);return;}
 if(action==='retry-channel'){const s=data.servers.find(s=>s.id===id);await api('/api/servers/'+id+'/channel','POST',{channel_id:s.diagnostics.checked_channel_id});await refresh();openDiagnostics(data.servers.find(s=>s.id===id));return;}
 if(action==='diagnostics'){openDiagnostics(data.servers.find(s=>s.id===id));return;}
 if(action==='verification-recheck'){editor('Unlock account recheck','<p>First complete the account verification inside Discord. This only allows a new check; it does not prove commands will be accepted.</p>'+check('confirmed','I completed verification for this account in Discord',false),v=>api('/api/accounts/'+id+'/verification-recheck','POST',v),'Unlock recheck');return;}
 if(action==='run-diagnostics'){el.disabled=true;try{await api('/api/servers/'+id+'/diagnostics','POST',{resume:el.dataset.resume==='true'});await refresh();openDiagnostics(data.servers.find(s=>s.id===id));}finally{el.disabled=false;}return;}
 if(action==='manual-bump'){const server=data.servers.find(s=>s.id===id);if(!server.active||!server.can_activate){openDiagnostics(server);return;}el.disabled=true;try{const result=await api('/api/servers/'+id+'/manual','POST',{});await refresh();toast(result.message);}finally{el.disabled=false;}return;}
 if(action==='save-channel-paused'){const channel=dialog.querySelector('[name=channel_id]').value.trim();if(!channel){toast('Enter the channel ID first.');return;}await api('/api/servers/'+id+'/setup-details','POST',{channel_id:channel});dialog.close();await refresh();toast('Channel saved. Bumping is paused until Check & start passes.');return;}
 if(action==='setup-details'){const s=data.servers.find(s=>s.id===id);editor('Complete setup · '+s.name,input('name','Server label (optional)',s.label||s.name)+input('guild_id','Server ID (leave blank if unknown)',s.guild_id,'text','pattern="[0-9]{15,22}"')+input('channel_id','Bump channel ID (leave blank if unknown)',s.channel_id,'text','pattern="[0-9]{15,22}"')+'<p class="help">Save what you know. This pauses bumping until the details are complete and Check & start passes. Do not use the server ID as a placeholder for the channel.</p>',v=>api('/api/servers/'+id+'/setup-details','POST',v),'Save details & pause');return;}
 if(action==='save-draft'){const v=Object.fromEntries(new FormData(dialog.querySelector('form')));if(dialog.querySelector('#setup-count')){v.token_count=Number(dialog.querySelector('#setup-count').value);v.accounts=[...dialog.querySelectorAll('[data-token-slot]')].map(e=>({token:e.value}));if(!v.account_source)v.account_source=v.accounts.some(a=>a.token.trim())?'manual':'none';}await api('/api/drafts','POST',{...v,customer_id:v.customer_id||data.user.id});dialog.close();await refresh();toast('Draft saved with your selected accounts. Complete its details, then Check & start.');return;}
 if(action==='change-channel'){const server=data.servers.find(s=>s.id===id);editor('Change bump channel',input('channel_id','New channel ID',server.diagnostics?.kind==='channel'&&server.diagnostics?.ready===false&&server.diagnostics?.checked_channel_id?server.diagnostics.checked_channel_id:server.channel_id,'text','required pattern="[0-9]{15,22}"')+'<button type="button" class="secondary" data-action="save-channel-paused" data-id="'+id+'">Save channel &amp; pause</button><p class="help">You can save the ID now and fix permissions later. Saving without verification pauses this setup.</p><p class="help">1. In Discord, right-click the bump channel and Copy Channel ID (Developer Mode must be on). 2. We check each linked account against that channel. 3. If checks pass, we save it; otherwise we show exactly what needs fixing. Customers can make one successful change per day; admins can correct it without that limit. Existing bump cooldowns are preserved.</p>',v=>api('/api/servers/'+id+'/channel','POST',v),'Check new channel');return;}
 if(action==='pro-settings'){const v=data.servers.find(s=>s.id===id),o=v.pro_status?.options||{mode:'normal',budget:12,reserve:0,timezone:'UTC',start:'09:00',end:'21:00',times:['09:00','15:00','21:00']};editor('DISBOARD Pro settings','<p>Normal bumps always remain available. Acceleration spends the server’s shared Pro allowance. DISBOARD Pro is a separate subscription.</p><label>Mode<select name="mode">'+[['normal','Normal only · no automatic accelerated uses'],['fastest','Fastest available'],['spread','Spread budget over the day'],['hours','Selected hours'],['custom','Custom times']].map(([k,l])=>'<option value="'+k+'" '+(o.mode===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+input('budget','Maximum Bumpy uses per rolling 24 hours',o.budget,'number','min="0" max="12" required')+input('reserve','Leave this many uses for manual bumps',o.reserve,'number','min="0" max="12" required')+input('timezone','Timezone · e.g. Asia/Karachi',o.timezone,'text','required')+input('start','Selected hours · from',o.start,'time','required')+input('end','Selected hours · until',o.end,'time','required')+input('times','Custom times · comma-separated HH:MM',o.times.join(', '),'text','required')+'<p class="help">Hours may cross midnight. Custom times are daily in the chosen timezone; missed times are skipped. Spread mode limits how frequently Bumpy spends a use; normal bumps may make spending unnecessary. Automatic acceleration saves your credit when a normal bump is within five minutes. Shared usage and actual cooldowns can change the schedule.</p><div id="pro-preview" class="help"></div>',async f=>{await api('/api/servers/'+id+'/pro-settings','POST',f);});const draw=()=>{const form=dialog.querySelector('#editor'),m=form.elements.mode.value;for(const k of ['start','end'])form.elements[k].closest('label').hidden=m!=='hours';form.elements.times.closest('label').hidden=m!=='custom';form.elements.timezone.closest('label').hidden=!['hours','custom'].includes(m);dialog.querySelector('#pro-preview').textContent=m==='normal'?'Preview: normal bumps only; no accelerated uses spent automatically.':'Preview: up to '+form.elements.budget.value+' Bumpy uses / rolling 24h; keep '+form.elements.reserve.value+' uses. Normal bumps continue between eligible accelerated opportunities.';};dialog.querySelector('#editor').addEventListener('input',draw);draw();return;}
 if(action==='pro-normal'||action==='pro-accelerated'){editor(action==='pro-normal'?'Queue normal bump':'Use one accelerated bump','<p>'+(action==='pro-normal'?'Waits until a normal bump is available and spends no accelerated use.':'May spend one shared accelerated use. Your rolling budget and DISBOARD cooldown apply; the manual action may use your reserved balance. No charge occurs unless DISBOARD accepts it.')+'</p>',()=>api('/api/servers/'+id+'/pro-settings','POST',{manual:action==='pro-normal'?'normal':'accelerated'}),'Queue bump');return;}
 if(action==='change-plan'){const server=data.servers.find(s=>s.id===id),pro=server.bumper_mode!=='disboard_pro';editor(pro?'Switch to DISBOARD Pro':'Switch to Standard','<p class="help">'+(pro?'You must purchase DISBOARD Pro for this Discord server first. Bumpy does not include or purchase that subscription. Pro allows faster bumps only while its rolling limit permits.':'This server will use the 2-hour cooldown and Standard spacing.')+'</p>'+(pro?'<label class="check"><input type="checkbox" name="subscription_acknowledged" required>I confirm this server has DISBOARD Pro.</label>':'')+'<p class="help">Normal bumps remain available. Enable accelerated spending separately in Pro bump settings; actual cooldowns and shared usage apply.</p>',v=>api('/api/servers/'+id+'/plan','POST',{...v,bumper_mode:pro?'disboard_pro':'disboard'}),'Confirm plan');return;}
 if(action==='refresh-details'){await api('/api/refresh-details','POST',scope?{customer_id:scope}:{});await refresh();toast('Fetching Discord names, icons and accounts. This may take a few minutes.');}
 if(action==='toggle-server'){const server=data.servers.find(s=>s.id===id);el.disabled=true;try{await api('/api/servers/'+id,'PATCH',{[el.dataset.field]:!server[el.dataset.field]});await refresh();refreshSettings();toast('Setting saved.');}finally{el.disabled=false;}}
 if(action==='refresh'){await refresh();toast('Dashboard updated.');}
 if(action==='logout'){await api('/api/logout','POST',{});data=null;scope='';csrf='';setTeam('');login();}
 if(action==='new-customer')customerEditor();
 if(action==='edit-customer')customerEditor(data.customers.find(c=>c.id===id));
 if(action==='view-customer'){await api('/api/view-customer','POST',{id});scope=id;page='overview';await refresh();}
 if(action==='exit-view'){scope='';page='customers';await refresh();}
 if(action==='card-view'){try{localStorage.setItem('bumpy-card-view',detailed()?'simple':'detailed');}catch{}render();return;}
 if(action==='advanced-new'){advancedEditor();addDraftButton();}
 if(action==='advanced-manage')advancedManage(data.servers.find(s=>s.id===id));
 if(action==='advanced-edit')advancedEditor(data.servers.find(s=>s.id===id));
 if(action==='own-accounts'){ownAccounts(data.servers.find(s=>s.id===id));return;}
 if(action==='advanced-check'){await api('/api/servers/'+id+'/diagnostics','POST',{});await refresh();openDiagnostics(data.servers.find(s=>s.id===id));return;}
 if(action==='advanced-activate'){await api('/api/servers/'+id,'PATCH',{active:true});dialog.close();await refresh();}
 if(action==='edit-server')serverEditor(data.servers.find(s=>s.id===id));
 if(action==='new-server'){
  if(!data.customers.length){toast('Create a customer first.');return;}
  editor('Add a server','<label>Customer<select name="customer_id">'+data.customers.map(c=>'<option value="'+c.id+'">'+esc(c.display_name)+'</option>').join('')+'</select></label>'+input('name','Server name','','text','required')+input('guild_id','Discord server ID','','text','required pattern="[0-9]{15,22}"')+input('channel_id','Bump channel ID','','text','required pattern="[0-9]{15,22}"')+'<p class="help">Works for regular and advanced customers within their setup allowance. New servers start paused. Choose manual tokens or assign accounts from the pool. Check that each account has joined the server before activating.</p>'+planSelect('disboard')+accountChoice(true),v=>api('/api/servers','POST',{...v,token_count:Number(v.token_count)}),'Add server');bindAdminMode();bindAccountChoice();addDraftButton();
 }
 if(action==='test-account'){
  el.disabled=true;
  try{const server=data.servers.find(s=>s.accounts.some(a=>a.id===id));await api('/api/accounts/'+id+'/test','POST',{});dialog.close();await refresh();openDiagnostics(data.servers.find(s=>s.id===server.id));}finally{el.disabled=false;}
 }

 if(action==='repair-join'||action==='resume-join'){
   const manual=action==='repair-join';
   if(manual&&!confirm('Pause the bot for these pending joins? Repair the setup here, then choose Retry bot to resume. No credentials will be posted.'))return;
   await api('/api/servers/'+encodeURIComponent(id)+'/join-method','POST',{method:manual?'admin':'bot',scope:'join'});await refresh();return;
 }
 if(action==='import-tokens')editor('Add tokens','<label>One token per line<textarea name="tokens" rows="8" required maxlength="30000" autocomplete="off" spellcheck="false"></textarea></label><p class="help">Up to 200 at a time. Duplicates are skipped, lines that aren’t tokens are reported, and unchecked accounts stay on hold until checked and authorized for instant join.</p>'+(data.emergency?.checks===false?'<p>Login checks are paused in Emergency Room.</p>':check('check_accounts','Check new accounts after adding',true)),async v=>{const r=await api('/api/tokens','POST',v);await refresh();toast(r.added+' added · '+r.duplicates+' already in the pool'+(r.rejected.length?' · '+r.rejected.length+' skipped (line '+r.rejected.slice(0,3).map(x=>x.line+': '+x.reason).join('; line ')+(r.rejected.length>3?'; …':'')+')':'')+(r.checking?'. Checking their logins now.':'.'));},'Save tokens');
 if(action==='assign-tokens'||action==='add-account'){dialog.close();editor('Add accounts',accountChoice(),v=>api('/api/servers/'+id+'/account-selection','POST',v),'Assign & pause');bindAccountChoice();return;}
 if(action==='bot-link-any'||action==='bot-link-renew'){if(action==='bot-link-renew'&&!confirm('Make a new authorize link? The old link and bookmarks stop working.'))return;const r=await api('/api/tokens/bot-link-any','POST',{renew:action==='bot-link-renew'});try{await navigator.clipboard.writeText(r.url);toast(action==='bot-link-renew'?'New link copied. Update your bookmark.':'Link copied. Bookmark it, then open it while logged in as a pool account.');}catch{prompt('Copy this link and bookmark it:',r.url);}return;}
 if(action==='bot-link'){const r=await api('/api/tokens/'+id+'/bot-link','POST',{});try{await navigator.clipboard.writeText(r.url);toast('Link copied. Open it where you are logged in to Discord as this account, then press Authorize.');}catch{prompt('Copy this link and open it where you are logged in to Discord as this account:',r.url);}return;}
 if(action==='hold-token'){const t=data.tokens.find(t=>t.id===id);await api('/api/tokens/'+id,'PATCH',{quarantined:!t.quarantined});await refresh();}
 if(action==='test-token'){el.disabled=true;try{const r=await api('/api/tokens/'+id+'/test','POST',{});await refresh();toast({ready:'Login works.',invalid:'Login failed. Account status is unconfirmed.',inconclusive:'Unclear result. Account held.',paused:'Check paused. Result discarded.',verification_required:'Discord wants this account verified.',unavailable:'Discord could not be reached. Try again shortly.'}[r.status]||'Login check: '+r.status);}finally{el.disabled=false;}}
 if(action==='delete-token')editor('Delete saved token','<p>This permanently removes this unused token from the pool.</p>'+input('confirmation','Type DELETE to confirm','','text','required pattern="DELETE"'),()=>api('/api/tokens/'+id,'DELETE',{}),'Delete token');
 if(action==='cleanup-suspended'){const result=await api('/api/servers/cleanup-suspended');if(!result.servers.length){toast('No suspended customer servers to clean.');return;}editor('Clean suspended servers','<p>This list covers all pages and ignores search filters. Select only the setups to delete. Only customers with disabled access, paused service or suspended billing are included. Customers and billing records remain.</p>'+result.servers.map(v=>check('setup_'+v.id,esc(v.customer_name)+' · '+esc(v.name),false)).join('')+check('leave_guilds','Have assigned accounts leave Discord servers',true)+input('confirmation','Type DELETE to confirm','','text','required pattern="DELETE"'),async v=>{const ids=result.servers.filter(row=>v['setup_'+row.id]).map(row=>row.id);if(!ids.length)throw new Error('Select at least one setup.');return api('/api/servers/cleanup-suspended','POST',{ids,leave_guilds:v.leave_guilds});},'Delete selected servers');return;}
 if(action==='delete-customer-servers'){dialog.close();editor('Delete all customer servers','<p>Remove every setup belonging to this customer. Their login and billing remain. Shared accounts still needed by another setup in the same Discord server will stay.</p>'+check('leave_guilds','Have assigned accounts leave Discord servers',true)+input('confirmation','Type DELETE to confirm','','text','required pattern="DELETE"'),async v=>{const result=await api('/api/customers/'+id+'/servers','DELETE',{leave_guilds:v.leave_guilds});toast(result.message);},'Delete all servers');return;}
 if(action==='delete-account'||action==='delete-server'||action==='delete-customer'){
  const resource=action.replace('delete-','');dialog.close();
  editor('Delete '+resource,'<p class="form-description">This permanently removes the '+resource+(resource==='customer'?' and its servers':'')+'. Service-pool tokens return when no other servers use them. Customer-owned tokens are deleted with the setup. Historical activity remains for auditing.</p>'+(resource!=='account'?check('leave_guilds','Have assigned accounts leave Discord servers',true)+'<p class="help">Shared accounts needed by other setups in the same Discord server stay. Failed leaves retry automatically and notify admins.</p>':'')+input('confirmation','Type DELETE to confirm','','text','required pattern="DELETE"'),async v=>{const result=await api('/api/'+({account:'accounts',server:'servers',customer:'customers'}[resource])+'/'+id,'DELETE',resource==='account'?{}:{leave_guilds:v.leave_guilds});if(result.message)toast(result.message);},'Delete '+resource);
 }
 if(action==='spacing'){
  const c=data.customers.find(c=>c.id===id)||data.customers[0];editor('Server timing',timingInputs(c)+'<p class="help">0 = automatic. Four Standard servers: 30 minutes apart. Two Pro servers: 15 minutes apart. Groups never hold each other up. With one active server, only its cooldown applies. Custom commands are excluded.</p>',v=>api('/api/customers/'+c.id,'PATCH',{gap_minutes:Number(v.gap_minutes),pro_gap_minutes:Number(v.pro_gap_minutes)}));
 }
 if(action==='worker'){await api('/api/worker','POST',{enabled:!data.worker_enabled});await refresh();}
 if(action==='discord-reminders'){el.disabled=true;try{const on=!data.user.email?.discord_reminders;await api('/api/me/notifications','PATCH',{discord_reminders:on});await refresh();toast(on?'Discord reminders on.':'Discord reminders off. Reminders come by email only.');}catch(e){toast(e.message);}finally{el.disabled=false;}return;}
 if(action==='trial-spots'&&isAdmin()){editTrialSpots();return;}
 if(action==='email-change'){if(window.EmailGate)EmailGate.open(data.user,()=>refresh());return;}
 if(action==='email-later'){try{localStorage.setItem('bumpy-email-later',String(Date.now()+7*86400000));}catch{}render();return;}
 if(action==='email-status'){
   el.disabled=true;
   try{
     const {status}=await api('/api/settings/email/status','POST',{id});
     el.previousElementSibling.textContent=mailLabels[status]||'Unknown';
     el.closest('li').querySelector('small').textContent=['restricted','unavailable'].includes(status)?'Check failed. No email was resent.':'Status checked just now';
   }finally{el.disabled=false;}
   return;
 }
 if(action==='email-settings'){emailSettings();return;}
 if(action==='profile-name'){editor('Change your name',input('display_name','Your name',data.user.display_name,'text','required minlength="2" maxlength="60" autocomplete="nickname"')+'<p class="help">Shown to people on your team and to our support team.</p>',async v=>{await api('/api/me','PATCH',{display_name:v.display_name});return {message:'Name updated.'};},'Save name');return;}
 if(action==='sessions-others'){editor('Sign out other devices','<p>Every other browser and device signed in to your account is signed out. This one stays signed in.</p><p class="help">If you think someone else knows your password, change it too.</p>',async()=>{const r=await api('/api/sessions/others','DELETE',{});return {message:r.signed_out?'Signed out of '+r.signed_out+' other device'+(r.signed_out===1?'':'s')+'.':'No other devices were signed in.'};},'Sign them out');return;}
 if(action==='password')editor(data.user.has_password?'Change your password':'Set your password',(data.user.has_password?input('current','Current password','','password','required autocomplete="current-password"'):'<p>For your security, setting a password requires a Discord sign-in within the last five minutes. <a href="/api/auth/discord/start?return_to=/dashboard">Sign in with Discord again</a>, then return to Settings.</p>')+input('password','New password','','password','required minlength="12" maxlength="256" autocomplete="new-password"'),async v=>{await api('/api/password','POST',v);data=null;dialog.close();login();});
}
refresh().catch(()=>login());
// Use one dashboard poll even if token checks and setup progress are both active.
let lastPoll=0;
setInterval(async()=>{
 if(!data||dialog.open||polling||document.hidden||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 const fast=(page==='tokens'&&data.token_check?.running)||(data.servers||[]).some(s=>['joining','detecting','checking','choose'].includes(s.setup?.stage)||s.setup?.stage==='add_bot'&&s.setup.bot?.urls?.join||s.checking);
 const now=Date.now();
 if(!fast&&now-Math.max(lastSyncedAt,lastPoll)<14500)return;
 lastPoll=now;polling=true;
 try{await refresh({quiet:true});}
 catch{syncNotice('Dashboard updates are unavailable. Last refreshed '+(lastSyncedAt?new Date(lastSyncedAt).toLocaleTimeString():'not yet')+'. Reconnecting automatically.');}
 finally{polling=false;}
},3000);


function reviewInvitation(){return '<section class="review-invitation"><div class="review-spark" aria-hidden="true">✦</div><div><div class="eyebrow">YOUR EXPERIENCE DESERVES THE SPOTLIGHT</div><h2>How’s Bumpy treating your community?</h2><p>Share your honest experience in our Discord reviews channel. Your public review may be featured on our website.</p></div><a class="primary review-link" href="https://discord.gg/TsR9YDjG3w" target="_blank" rel="noopener noreferrer">Leave a review on Discord ↗</a></section>';}
function serverTimingBadge(s){if(s.bumper_mode==='custom')return '<p class="timing-chip">Independent timing · '+(s.delay_enabled?'random delay on':'random delay off')+'</p>';const groups=data.customers.find(c=>c.id===s.customer_id)?.spacing?.groups||[],i=groups.findIndex(g=>g.id===(s.spacing_group_id||''));return '<p class="timing-chip group-color-'+(s.spacing_enabled===0?'off':Math.max(i,0)%12)+'"><span class="group-dot"></span>'+esc(s.spacing_enabled===0?'Spacing off · own cooldown':groups[i]?.name||'Main group')+'</p>';}

function presetPicker(){return '<label>Quick setup · verified presets<select id="bumper-preset"><option value="">Choose a bumper</option><option value="other">Custom command · Other bots</option>'+(data.presets||[]).map(p=>'<option value="'+p.id+'">'+esc(p.name)+' · '+p.interval_minutes+' min</option>').join('')+'</select></label><p class="help">Paid listing plans require a separate subscription. Setup checks verify that the chosen command is available.</p>';}
function bindPresets(){const select=dialog.querySelector('#bumper-preset');if(!select)return;select.onchange=()=>{const mode=dialog.querySelector('#admin-mode,#setup-mode');if(select.value==='other'){mode.value='custom';mode.dispatchEvent(new Event('change'));dialog.querySelector('[name=application_id]').value='';dialog.querySelector('[name=command_name]').value='bump';dialog.querySelector('[name=interval_minutes]').value='120';dialog.querySelector('[name=application_id]').focus();return;}const p=data.presets.find(p=>p.id===select.value);if(!p)return;mode.value=p.bumper_mode;mode.dispatchEvent(new Event('change'));for(const field of ['application_id','command_name','interval_minutes']){const input=dialog.querySelector('[name='+field+']');if(input)input.value=p[field];}};}

function timingToggles(s,pending){return '<div class="quick-settings timing-quick-settings">'+(s.bumper_mode!=='custom'?'<div><span>Auto spacing</span><button class="toggle" role="switch" aria-checked="'+Boolean(s.spacing_enabled)+'" aria-label="Auto spacing for '+esc(s.name)+'" data-action="toggle-timing" data-field="spacing_enabled" data-id="'+s.id+'" '+(pending?'disabled':'')+'><span></span></button></div>':'<div class="independent-control"><span>Spacing</span><small>Independent</small></div>')+'<div><span>Random delay</span><button class="toggle" role="switch" aria-checked="'+Boolean(s.delay_enabled)+'" aria-label="Random delay for '+esc(s.name)+'" data-action="toggle-timing" data-field="delay_enabled" data-id="'+s.id+'" '+(pending?'disabled':'')+'><span></span></button></div></div>';}

function checkSummary(s){const r=s.diagnostics;if(s.checking)return '<div class="check-summary checking" role="status"><strong>Checking '+esc(r?.checked_channel_id||s.channel_id)+'…</strong><p>'+ (r?.completed||0)+' of '+(r?.total||s.accounts.length)+' accounts checked. You can leave this window; results will appear on the server card.</p></div>';if(!r)return '';const failed=r.kind==='channel'&&r.ready===false;return '<div class="check-summary '+(r.ready?'passed':'needs-fix')+'" role="status"><strong>'+(r.error?'Check interrupted':failed?'Channel not saved':r.kind==='channel'&&r.ready?'New channel saved':r.ready?'Checks passed':'Setup needs attention')+'</strong><p>'+(failed?'Requested channel '+esc(r.checked_channel_id||'(previous check)')+' did not pass. Your saved channel is '+esc(s.channel_id)+'. ':r.ready?'':'Bumping needs a successful check. ')+(r.healthy??0)+' healthy accounts; '+(r.required||s.minimum_accounts)+' needed.</p>'+(!r.ready&&r.results?.[0]?.detail?'<small>'+esc(r.results.find(a=>a.status!=='ready')?.detail||'')+'</small>':'')+'</div>';}

function addDraftButton(){const button=document.createElement('button');button.type='button';button.className='secondary';button.dataset.action='save-draft';button.textContent='Save draft · finish later';const note=document.createElement('p');note.className='help';note.textContent='Missing details? Save a draft with blank IDs or name. Drafts stay paused. Your selected pool accounts or pasted tokens are saved with the draft.';document.querySelector('#fields').prepend(note,button);}

let websiteStats=null,analyticsLoading=false,analyticsError='';
function restockPage(){
 const counts=data.trial_waitlist||{};
 const cards=[['Waiting','waiting','Awaiting a trial spot'],['Sending','sending','Currently processing'],['Emails sent','sent','Accepted by the email provider'],['Delivery failed','failed','Could not send'],['Skipped','skipped','No reminder needed'],['Expired','expired','Waitlist period ended']];
 return heading('Restock reminders','One-time email alerts for free trial spots.')+
  '<div class="stats waitlist-stats">'+cards.map(([label,key,note])=>'<section class="stat"><span class="stat-label">'+label+'</span><strong class="stat-value '+(key==='waiting'?'accent':key==='failed'&&counts[key]?'warn':'')+'">'+Number(counts[key]||0).toLocaleString()+'</strong><small>'+note+'</small></section>').join('')+'</div>';
}
function checkoutReport(c){
 if(!c)return '';
 const rate=(x,n)=>n?Math.round(1000*x/n)/10+'%':'—';
 const steps=[['Opened checkout',c.opened],['Picked slots',c.configured],['Reached review',c.reviewed],['Sent request',c.sent]];
 return '<section class="panel checkout-report"><div><h2>New checkout progress</h2><p class="help">Last 24 hours · furthest step per session, including trials</p>'+
 steps.map(([name,n],i)=>'<div class="checkout-stat"><span>'+name+'</span><meter min="0" max="'+(c.opened||1)+'" value="'+n+'" aria-label="'+name+'"></meter><b>'+n+'</b><small>'+(i?steps[i-1][1]-n+' fewer':'Sessions')+'</small></div>').join('')+
 '<p class="help">Each drop compares consecutive steps. Some sessions may still be in progress. A request can be unpaid.</p></div>'+
 '<div><h2>Trial to paid</h2><strong>'+rate(c.paid,c.claims)+'</strong><p>'+c.paid+' of '+c.claims+' trial customers</p><p class="help">First trial claims 14–44 days ago with a payment recorded within 14 days. Excludes voids and imported trials.</p></div></section>';
}
function analyticsPage(){
 const stale=!websiteStats||Date.now()-websiteStats.loaded>60000;
 if(!analyticsLoading&&!analyticsError&&stale){
   analyticsLoading=true;
   api('/api/website-analytics','GET',undefined,true).then(v=>{
     websiteStats={...v,loaded:Date.now()};
   }).catch(e=>{analyticsError=e.message||'Analytics could not be loaded.';})
     .finally(()=>{analyticsLoading=false;if(page==='analytics')render();});
 }
 const a=websiteStats;
 const title=heading('Website analytics','Visitor sessions and Discord interest over the last 24 hours.',
  '<button class="secondary" data-action="analytics-refresh" '+(analyticsLoading?'disabled':'')+'>'+(analyticsLoading?'Updating…':'Refresh')+'</button>');
 const issue=analyticsError?'<p class="error" role="alert">'+esc(analyticsError)+(a?' Showing the last available results.':'')+'</p>':'';
 if(!a)return title+issue+(analyticsLoading?'<div role="status" aria-label="Loading website activity"><span class="skeleton"></span><span class="skeleton short"></span><span class="skeleton tall"></span></div>':'');
 const metric=(name,n)=>'<div class="stat"><span class="stat-label">'+name+'</span><strong class="stat-value">'+Number(n||0).toLocaleString()+'</strong></div>';
 const list=(title,rows)=>'<section class="panel analytics-panel"><h2>'+title+'</h2>'+(rows?.length?rows.map(r=>'<div class="setting-row"><span>'+esc(r.name)+'<small class="muted">'+esc(r.destination||'')+'</small></span><strong>'+Number(r.count).toLocaleString()+'</strong></div>').join(''):'<p class="help">No activity recorded yet.</p>')+'</section>';
 const days=Array.from({length:7},(_,i)=>{
   const day=new Date((a.now||Date.now())-(6-i)*86400000).toISOString().slice(0,10);
   return a.days.find(d=>d.day===day)||{day,visitors:0,clicks:0};
 });
 const peak=Math.max(1,...days.flatMap(d=>[d.visitors,d.clicks]));
 const trend=days.map(d=>{
   const label=new Date(d.day+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
   return '<div class="trend-row"><span>'+label+'</span>'+['visitors','clicks'].map(key=>'<meter class="'+key+'" aria-label="'+label+' '+key+'" min="0" max="'+peak+'" value="'+Number(d[key])+'"></meter><strong>'+Number(d[key]).toLocaleString()+'</strong>').join('')+'</div>';
 }).join('');
 return title+issue+'<div class="stats">'+metric('Visitor sessions',a.visitors)+metric('Page views',a.views)+metric('Discord clicks',a.clicks)+metric('Sessions clicking Discord',a.clickers)+'</div>'+
 checkoutReport(a.checkout)+'<section class="panel analytics-panel"><h2>Last 7 days</h2><div class="trend-row trend-head"><span>UTC</span><span>Sessions</span><span>Discord clicks</span></div>'+trend+'</section>'+
 '<div class="traffic-lists">'+list('Popular pages',a.pages)+list('Referrers',a.sources)+list('Discord links',a.buttons)+'</div>'+
 '<p class="help">Sessions are counted per browser tab. A Discord click does not confirm a join or purchase. Privacy settings and blocked tracking can affect these counts. Events expire after 30 days.</p>';
}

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

// ---- Premium card and settings ----
const ICONS={tiles:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
 bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 6-3 8h18c0-2-3-1-3-8M10 21h4"/>',
 inbox:'<path d="M3 13 6 4h12l3 9v7H3zM3 13h5l2 3h4l2-3h5"/>',
 server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h1M7 17.5h1"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
 chart:'<path d="M4 3v17h17M9 15v-4m5 4V5m5 10V8"/>',
 menu:'<path d="M3 5h18M3 12h18M3 19h18"/>',
 exit:'<path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',card:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',zap:'<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',space:'<path d="M5 9 2 12l3 3"/><path d="m19 9 3 3-3 3"/><path d="M2 12h20"/>',shuffle:'<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',hash:'<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',star:'<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',plus:'<path d="M12 5v14M5 12h14"/>',link:'<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',bot:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M12 8V4H8"/><path d="M9 13v2M15 13v2"/>',move:'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',trash:'<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',pulse:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',chevron:'<path d="m9 18 6-6-6-6"/>',id:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/>'};
function ico(name,cls=''){return '<svg class="ico '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[name]||'')+'</svg>';}
function untilText(t){const m=Math.round((t-Date.now())/60000);return m<=1?'Any moment':m<60?'in '+m+' min':'in '+Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':'');}
// The simple card: what a customer looks at every day, with everything else one tap away in Settings.
function simpleCard(s,status){
 const pending=s.lease_until>Date.now()||s.checking,usable=s.healthy_accounts??s.accounts.filter(a=>a.status==='ready').length;
 const paused=data.customers.find(c=>c.id===s.customer_id)?.service_paused,next=s.active&&!paused?s.projected_due:0;
 const span=next&&s.last_success&&next>s.last_success?Math.min(100,Math.max(4,Math.round(100*(Date.now()-s.last_success)/(next-s.last_success)))):0;
 const live=s.active&&!paused&&['scheduled','awaiting_confirmation','cooldown','retry'].includes(s.state);
 s._wizard=setupWizard(s);
 const channel=s.channel_name?'#'+s.channel_name:s.channel_id?(detailed()?'Channel '+s.channel_id:'Bump channel set'):'No bump channel yet';
 const group=serverTimingBadge(s).replace('<p class="timing-chip','<span class="sc-chip timing-chip').replace(/<\/p>\s*$/,'</span>');
 const avatars=s.accounts.slice(0,3).map(a=>'<span class="account-indicator '+(a.id===s.next_account_id?'next-bump':'')+'" title="'+esc(a.id===s.next_account_id?'Next to bump':(a.display_name||a.username||a.label))+'">'+identityImage(a.avatar_url,a.username||a.label,'account-avatar')+'</span>').join('');
 const toggle='<button class="toggle" role="switch" aria-checked="'+Boolean(s.active)+'" aria-label="Auto-bump for '+esc(s.name)+'" data-action="toggle-server" data-field="active" data-id="'+s.id+'" '+(pending||(!s.active&&!s.can_activate)?'disabled':'')+'><span></span></button>';
 if(status)return customerCard(s,status,pending,usable,!s.channel_name&&s.channel_id?'Channel ID · '+s.channel_id:channel,group,avatars,toggle,span,next);
 return '<article class="server-card sc'+(live?' sc-live':'')+'"><header class="sc-head">'+identityImage(s.icon_url,s.name)+'<div class="grow"><h3>'+esc(s.name)+'</h3><small>'+esc(channel)+'</small></div><span class="sc-status">'+badge(cardState(s))+'</span></header>'
  +'<div class="sc-stats"><div><small>Last bump</small><strong title="'+esc(date(s.last_success))+'">'+ago(s.last_success)+'</strong></div><div><div class="sc-next-head"><small>Next bump</small><label class="sc-mini" title="Auto-bump on or off">Auto'+toggle+'</label></div><strong>'+(paused?'Service paused':next?untilText(next):s.active?'Waiting for a fix':'Paused')+'</strong>'+(next?'<span>'+date(next)+'</span>':'')+'</div></div>'
  +(span?'<div class="sc-cooldown" title="Time until the next bump"><span data-width="'+span+'"></span></div>':'')
  +(pending?'<p class="bump-motion"><span>🚀</span> '+(s.bumper_mode==='custom'?'Sending command…':'Checking for bump confirmation…')+'</p>':s.last_success&&Date.now()-s.last_success<60000?'<p class="bump-success">✓ '+(s.bumper_mode==='custom'?'Command sent':'Bump confirmed')+' · '+ago(s.last_success)+'</p>':'')
  +s._wizard+(!s._wizard&&(s.checking||!s.active)?checkSummary(s):'')+(s.incident?'<p class="server-notice">Unresolved issue · '+s.incident.failures+' unsuccessful attempts.</p>':'')+proDetails(s)+(s.detail&&!s._wizard?'<p class="'+(['blocked','retry','billing_suspended'].includes(s.state)?'server-notice':'server-info')+'">'+esc(s.detail)+'</p>':'')
  +'<div class="sc-chips"><span class="sc-chip">'+ico('zap')+esc(modeLabel(s))+'</span>'+group+'</div>'
  +'<footer class="sc-foot"><span class="sc-accounts" title="'+usable+' of '+s.accounts.length+' bump accounts ready"><span class="linked-avatars">'+avatars+'</span>'+usable+'/'+s.accounts.length+'</span>'+serverActions(s,pending)+'</footer></article>';
}
// Settings: icon rows with a one-line explanation and a switch or an arrow; a separate danger zone.
function settingsFields(s){
 const pending=s.lease_until>Date.now()||s.checking,busy=pending,stuck=s.state==='blocked'||s.state==='billing_suspended';
 const usable=s.healthy_accounts??s.accounts.filter(a=>a.status==='ready').length;
 const tg=(field,action,on,label,off)=>'<button type="button" class="toggle" role="switch" aria-checked="'+Boolean(on)+'" aria-label="'+label+' for '+esc(s.name)+'" data-action="'+action+'" data-field="'+field+'" data-id="'+s.id+'" '+(off?'disabled':'')+'><span></span></button>';
 const text=(title,sub)=>'<span class="set-text"><strong>'+title+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</span>';
 const row=(icon,title,sub,control)=>'<div class="set-row"><span class="set-ico">'+ico(icon)+'</span>'+text(title,sub)+control+'</div>';
 const nav=(icon,title,sub,action,cls='',off=false)=>'<button type="button" class="set-row nav '+cls+'" data-action="'+action+'" data-id="'+s.id+'" '+(off?'disabled':'')+'><span class="set-ico">'+ico(icon)+'</span>'+text(title,sub)+ico('chevron','set-chev')+'</button>';
 const link=(icon,title,sub,href,external=true)=>'<a class="set-row nav" href="'+esc(href)+'"'+(external?' target="_blank" rel="noopener noreferrer"':'')+'><span class="set-ico">'+ico(icon)+'</span>'+text(title,sub)+ico(external?'link':'chevron','set-chev')+'</a>';
 const group=(title,body,cls='')=>body?'<section class="set-group '+cls+'"><h3>'+title+'</h3><div class="set-list">'+body+'</div></section>':'';
 const apps=data.servers.filter(v=>v.guild_id===s.guild_id).map(v=>v.application_id).join(',');
 const bumping=row('zap','Auto-bump',s.active?'On · Bumpy bumps this server for you':'Off · no bumps are sent',tg('active','toggle-server',s.active,'Auto-bump',pending||(!s.active&&!s.can_activate)))
  +row('repeat','Cycle accounts','Take turns between the bump accounts',tg('cycling','toggle-server',s.cycling,'Cycle accounts',pending||s.accounts.length<2))
  +(s.bumper_mode!=='custom'?row('space','Auto spacing','Keep your servers’ bumps apart',tg('spacing_enabled','toggle-timing',s.spacing_enabled,'Auto spacing',pending)):'')
  +row('shuffle','Random delay','Natural-looking bump times',tg('delay_enabled','toggle-timing',s.delay_enabled,'Random delay',pending));
 const server=nav('hash','Bump channel',s.channel_name?'#'+esc(s.channel_name):'Not chosen yet','change-channel','',busy)
  +(s.bumper_mode!=='custom'&&!(stuck&&s.bumper_mode!=='disboard_pro')?nav('star',s.bumper_mode==='disboard_pro'?'DISBOARD Pro':'Upgrade to Pro',s.bumper_mode==='disboard_pro'?'Faster bumps · switch back to Standard here':'Faster bumps with a DISBOARD Pro subscription','change-plan','',busy):'')
  +(!isAdmin()&&/^\d{15,22}$/.test(s.guild_id)?link('plus','Add another bot to this server','Discadia, OneBump… uses one slot; the accounts here are reused','/purchase?guild='+encodeURIComponent(s.guild_id)+'&name='+encodeURIComponent(s.name)+(s.invite?'&invite='+encodeURIComponent(s.invite):'')+'&apps='+encodeURIComponent(apps),false):'')
  +(s.bumper_mode!=='custom'&&/^\d{15,22}$/.test(s.guild_id)?link('link','View on DISBOARD','Your public listing','https://disboard.org/server/'+encodeURIComponent(s.guild_id)):'');
 const accounts=nav('users','Accounts',usable+' of '+s.accounts.length+' working',s.managed_setup?'advanced-manage':'edit-server')
  +nav('clock','Timing & group','Spacing group and bump timing','server-timing')
  +(s.bumper_mode==='custom'?nav('clock','Command interval','Every '+s.interval_minutes+' minutes','custom-plan'):'')
  +((hasAdminAccess()||s.managed_setup)?nav('id','Setup details','Server, channel and bot IDs','setup-details'):'')
  +(s.bot?.add_url?link('bot',s.bot.present?'Add Bumpy bot again':'Add Bumpy bot',s.bot.present?esc(s.bot.problem||'It needs Administrator'):'Lets Bumpy fix channel access for you',s.bot.add_url):s.bot?.present?row('bot','Bumpy bot','Added ✓ · gives the bump accounts the “Bumpy accounts” role, keeps your bump channel open to them'+(s.bot.invite?', and invites removed or replacement accounts in by itself':''),''):'')
  +(hasAdminAccess()?nav('gear','Admin settings','Staff only','admin-server'):'');
 const danger=(!s.setup?.move?nav('move','Move to another server','Keep your settings, bump a different server','move-server'):'')+(!isAdmin()?nav('trash','Remove server','Frees this slot · the bump accounts leave your server','remove-server','danger'):'');
 return group('Bumping',bumping)+group('Server',server)+group('Accounts & timing',accounts)+group('Danger zone',danger,'danger');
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

// After a page opens: stagger its cards and count numbers up. Background refreshes keep the page still.
{
  const baseRender = render;
  render = function () {
    const before = lastRenderKey; baseRender();
    // The page's security policy blocks inline style attributes, so bar widths are set here.
    const pct = v => Math.max(0, Math.min(100, Number(v) || 0)) + '%';
    root.querySelectorAll('[data-width]').forEach(el => { if (el.dataset.from != null && el.dataset.from !== el.dataset.width) { el.style.width = pct(el.dataset.from); void el.offsetWidth; } el.style.width = pct(el.dataset.width); });
    if (lastRenderKey === before) return;
    const content = root.querySelector('.content.page-enter');
    if (!content) return;
    content.querySelectorAll('.stat,.server-card,.slots-panel,.panel,.billing-customer,.purchase-request,.spacing-panel,.help-strip,.todo,.settings-grid>section,.analytics-card').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 14)));
    content.querySelectorAll('.stat-value,.revenue-value,.slots-panel .total').forEach(el => el.setAttribute('data-count', ''));
    countUp(content);
  };
}

// After the customer answers the channel step: refresh the dashboard.
window.onChannelStep=async()=>{try{await refresh({quiet:true});}catch{}};
window.onJoinStep=()=>refresh({quiet:true});

// Customers who use their own Discord accounts: paste the account tokens, nothing else. Bumpy then finds the bump
// channel (with the confirm window) and runs the checks.
function ownAccounts(s){
 if(!s)return;dialog.close();
 const custom=s.bumper_mode==='custom',min=custom?1:2,place=esc(s.discord_name||s.name);
 const row=i=>'<label class="own-row">Account '+(i+1)+'<input name="token'+i+'" type="password" autocomplete="off" spellcheck="false" placeholder="Paste the account token" '+(i<min?'required':'')+'></label>';
 editor('Add your accounts','<p class="help own-lead">Paste the token of each Discord account Bumpy should bump with. '+(custom?'One is enough.':'Use 2 to 4 accounts; 3 is best.')+'</p>'
  +'<div class="own-check"><strong>Before you save</strong><ul><li>Each account is already a member of <b>'+place+'</b>.</li><li>Use accounts you control. Tokens are encrypted and never shown again.</li></ul></div>'
  +'<div id="own-rows">'+[0,1,2].map(row).join('')+'</div><button type="button" class="secondary small" id="own-more">+ Add a 4th account</button>'
  +'<p class="help">After saving, Bumpy finds your bump channel, asks you to confirm it, checks every account and starts bumping.</p>',
  async v=>{const tokens=Object.keys(v).filter(k=>/^token\d$/.test(k)).sort().map(k=>String(v[k]||'').trim()).filter(Boolean);
   if(tokens.length<min)throw new Error(custom?'Paste at least one account token.':'Paste at least two account tokens.');
   if(new Set(tokens).size!==tokens.length)throw new Error('Each account needs a different token.');
   await api('/api/advanced/servers/'+s.id,'POST',{name:s.label||s.name,guild_id:s.guild_id,channel_id:s.channel_id||'',bumper_mode:s.bumper_mode||'disboard',application_id:s.application_id,command_name:s.command_name,interval_minutes:Number(s.interval_minutes)||120,customer_id:s.customer_id||data.user.id,accounts:tokens.map(token=>({token})),start:true});
   await refresh({quiet:true});return {message:'Accounts saved. Bumpy is finding your bump channel now.'};},'Save & start');
 const more=document.querySelector('#own-more');more.onclick=()=>{document.querySelector('#own-rows').insertAdjacentHTML('beforeend',row(3));more.remove();};
}

// Account menu (top right): avatar with initials; menu with the name, Discord status and the usual places.
let acctOpen=false;
function profileImage(u){
 const fallback=esc(Array.from((u.display_name||u.username||'?').trim())[0]?.toUpperCase()||'?');
 return u.avatar_url&&u.avatar_url!==avatarFailed
  ? '<img class="acct-img" src="'+esc(u.avatar_url)+'" alt="" data-fallback="'+fallback+'" referrerpolicy="no-referrer">'
  : fallback;
}
function accountMenu(){
 const u=data?.user;if(!u)return '';
 const name=u.display_name||u.username||'You';
 // Their Discord profile picture; without one, a plain user icon.
 const av=big=>'<span class="acct-av'+(big?' big':'')+'" aria-hidden="true">'+profileImage(u)+'</span>';
 const customer=u.role==='customer';
 const discord=customer?(u.discord_id?'<div class="acct-discord ok"><span class="acct-dot"></span>Discord connected</div>':'<div class="acct-discord"><a class="acct-connect" href="/api/auth/discord/start?link=1&return_to=%2Fdashboard">Connect Discord</a><small>Get bump alerts and billing notices in Discord.</small></div>'):'';
 const item=(attrs,icon,label)=>'<'+(attrs.startsWith('href')?'a ':'button type="button" ')+attrs+' role="menuitem" class="acct-item">'+ico(icon)+'<span>'+label+'</span></'+(attrs.startsWith('href')?'a':'button')+'>';
 return '<div class="acct"><button type="button" class="acct-btn" aria-haspopup="menu" aria-expanded="'+acctOpen+'" aria-label="Account: '+esc(name)+'" title="'+esc(name)+'">'+av(false)+'</button>'
  +'<div class="acct-pop" role="menu" '+(acctOpen?'':'hidden')+'><div class="acct-head">'+av(true)+'<div><strong>Hi, '+esc(name.split(' ')[0])+'!</strong><small>@'+esc(u.username||'')+(customer?'':' · '+esc(u.role))+'</small></div></div>'+discord
  +'<div class="acct-list">'+(data.team_view?item('data-action="team-exit"','chevron','Back to my account'):customer?item('data-page="billing"','card','Billing')+item('data-page="team"','users','Team')+item('href="/purchase?more=1"','plus','Get more slots'):'')+(data.team_view?'':item('data-page="settings"','gear','Settings'))+item('data-lang-menu aria-haspopup="menu"','globe','Language')+item('href="'+discordInvite+'" target="_blank" rel="noopener noreferrer"','help','Support ↗')+'</div>'
  +teamShared(item)
  +'<button type="button" class="acct-out" data-action="logout">Sign out</button></div></div>';
}
document.addEventListener('click',e=>{
 document.querySelectorAll('details.more-menu[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('.more-pop button,.more-pop a'))d.open=false;});
 const btn=e.target.closest?.('.acct-btn'),pop=document.querySelector('.acct-pop');
 if(btn){e.preventDefault();e.stopPropagation();acctOpen=!acctOpen;if(pop)pop.hidden=!acctOpen;btn.setAttribute('aria-expanded',String(acctOpen));if(acctOpen)pop?.querySelector('.acct-item,.acct-connect,.acct-out')?.focus();return;}
 if(acctOpen&&(!e.target.closest?.('.acct-pop')||e.target.closest?.('.acct-item,.acct-out'))){acctOpen=false;if(pop)pop.hidden=true;document.querySelector('.acct-btn')?.setAttribute('aria-expanded','false');}
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&acctOpen){acctOpen=false;const pop=document.querySelector('.acct-pop');if(pop)pop.hidden=true;const b=document.querySelector('.acct-btn');b?.setAttribute('aria-expanded','false');b?.focus();}});
// After returning from Discord: say what happened, then tidy the address bar.
{const q=new URLSearchParams(location.search).get('discord');if(q){setTimeout(()=>{try{toast(q==='connected'?'Discord connected. Bump alerts and billing notices now reach you there.':q==='taken'?'That Discord account already has its own Bumpy account. Sign in with Discord, or ask support to merge them.':'');}catch{}},1200);history.replaceState(null,'',location.pathname);}}

const USER_ICON='<svg class="acct-user" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.2-4 4.1-6 7.5-6s6.3 2 7.5 6"/></svg>';
// A picture that fails to load (deleted or changed on Discord) falls back to the user icon.
let avatarFailed='';
document.addEventListener('error',e=>{if(e.target?.classList?.contains('acct-img')){avatarFailed=e.target.getAttribute('src');e.target.replaceWith(document.createTextNode(e.target.dataset.fallback||'?'));}},true);

// Dashboard join counter: remembers what was shown per server and steps up one join at a time.
const dashJoins={};let dashJoinTimer=null;
function joinCount(s,w){
 if(!w?.total)return null;
 if(!(s.id in dashJoins))dashJoins[s.id]={shown:w.stage==='joining'?w.joined:w.total,hold:0};
 const d=dashJoins[s.id];
 if(d.shown<w.joined&&!dashJoinTimer){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)d.shown=w.joined;
  else dashJoinTimer=setInterval(()=>{let moving=false;for(const v of data?.servers||[]){const x=v.setup,y=dashJoins[v.id];if(x?.total&&y&&y.shown<x.joined){y.shown++;moving=true;if(y.shown>=x.total&&x.stage!=='joining'){y.hold=Date.now()+1100;setTimeout(()=>{try{render();}catch{}},1150);}}}if(!moving){clearInterval(dashJoinTimer);dashJoinTimer=null;}try{render();}catch{}},800);
 }
 return d;
}
// Check every 3 seconds while a setup is moving (accounts joining, finding the channel, or being checked).


// No Discord connected: Bumpy can't send bump alerts or billing notices, so ask once on the main pages.
function discordNotice(){if(isAdmin()||data?.impersonating||data?.user?.discord_id)return '';return '<div class="banner discord-connect"><span><strong>Discord alerts</strong>Get setup and billing updates.</span><a class="discord-button" href="/api/auth/discord/start?link=1&return_to=%2Fdashboard">Connect Discord</a></div>';}

// ---- Team access ----
Object.assign(ICONS,{eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'});
function teamBanner(){return '<div class="banner team-view-banner"><span>'+ico('eye')+'<span>Viewing <strong>'+esc(data.team_view.owner_name)+'’s</strong> servers · view only. You can see everything here but can’t change anything.</span></span><button class="secondary small" data-action="team-exit">Back to my account</button></div>';}
function teamShared(item){const list=(data.team_shared||[]).filter(x=>x.owner_id!==data.team_view?.owner_id);if(!list.length)return '';return '<div class="acct-shared"><small>Shared with you</small>'+list.map(x=>item('data-action="team-open" data-id="'+esc(x.owner_id)+'"','eye',esc(x.owner_name)+'’s servers')).join('')+'</div>';}
async function loadTeam(){if(teamLoading)return;teamLoading=true;try{teamData={...await api('/api/team','GET',undefined,true),loaded:Date.now()};teamError='';}catch(e){teamError=e.message;}finally{teamLoading=false;if(page==='team')render();}}
function teamScopeText(v){if(v==='all')return 'All servers';const n=(Array.isArray(v)?v:[]).filter(id=>data.servers.some(s=>s.id===id)).length;return n+' server'+(n===1?'':'s');}
function teamInitial(name){return esc((String(name||'?').trim()[0]||'?').toUpperCase());}
function teamPage(){
 if(!teamLoading&&!teamError&&(!teamData||Date.now()-teamData.loaded>30000))loadTeam();
 const d=teamData,inviteBtn='<button class="primary" data-action="team-invite"'+(data.servers.length?'':' disabled title="Add a server first"')+'>+ Invite a mod</button>';
 const head=heading('Team','Let your mods follow your servers. They see status, next bumps and history, but can’t change anything.',inviteBtn);
 if(teamError)return head+'<p class="error">'+esc(teamError)+'</p>';
 if(!d)return head+'<p role="status">Loading your team…</p>';
 const members=d.members.length?'<div class="team-list">'+d.members.map(m=>'<div class="team-row"><span class="team-av" aria-hidden="true">'+teamInitial(m.display_name)+'</span><div class="team-who"><strong>'+esc(m.display_name)+'</strong><small>@'+esc(m.username)+' · joined '+esc(new Date(m.created_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+'</small></div><span class="team-scope-chip">'+ico('eye')+esc(teamScopeText(m.servers))+'</span><div class="team-actions"><button class="secondary small" data-action="team-edit" data-id="'+esc(m.id)+'">Change</button><button class="secondary small danger-text" data-action="team-remove" data-id="'+esc(m.id)+'">Remove</button></div></div>').join('')+'</div>'
  :'<div class="team-empty"><div class="team-empty-art" aria-hidden="true"><span>'+ico('users')+'</span></div><strong>No one on your team yet</strong><p>Invite a mod with a link. They sign in with Discord and can follow your servers, view only.</p>'+inviteBtn+'</div>';
 const invites=d.invites.length?'<section class="panel team-panel"><h2>Invite links not used yet</h2><p class="help">For safety each link is shown once. Lost one? Cancel it and make a new one.</p><div class="team-list">'+d.invites.map(i=>{const days=Math.max(0,Math.ceil((i.expires_at-Date.now())/86400000));return '<div class="team-row"><span class="team-av link" aria-hidden="true">'+ico('link')+'</span><div class="team-who"><strong>Invite link</strong><small>Made '+esc(ago(i.created_at))+' · expires in '+days+' day'+(days===1?'':'s')+'</small></div><span class="team-scope-chip">'+ico('eye')+esc(teamScopeText(i.servers))+'</span><div class="team-actions"><button class="secondary small" data-action="team-revoke" data-id="'+esc(i.id)+'">Cancel link</button></div></div>';}).join('')+'</div></section>':'';
 const shared=d.shared.length?'<section class="panel team-panel"><h2>Shared with you</h2><div class="team-list">'+d.shared.map(x=>'<div class="team-row"><span class="team-av shared" aria-hidden="true">'+teamInitial(x.owner_name)+'</span><div class="team-who"><strong>'+esc(x.owner_name)+'’s servers</strong><small>'+x.count+' server'+(x.count===1?'':'s')+' · view only</small></div><div class="team-actions"><button class="secondary small" data-action="team-open" data-id="'+esc(x.owner_id)+'">Open</button><button class="secondary small" data-action="team-leave" data-id="'+esc(x.owner_id)+'">Leave</button></div></div>').join('')+'</div></section>':'';
 const rules='<section class="panel team-rules"><h2>What mods can do</h2><ul class="team-can"><li class="yes">See each server’s status, next bump and bump history</li><li class="yes">Get the live view you see, for the servers you pick</li><li class="no">Change settings, pause, start or delete anything</li><li class="no">See billing, payments or bump account details</li></ul><p class="help">Remove someone any time and they lose access straight away. Up to '+(d.max_members||10)+' people.</p></section>';
 return head+'<section class="panel team-panel"><div class="team-panel-head"><h2>People on your team</h2><span class="team-count">'+d.members.length+' of '+(d.max_members||10)+'</span></div>'+members+'</section>'+invites+shared+rules;
}
function teamScopeFields(current){const all=!Array.isArray(current);return '<div class="team-scope"><label class="team-radio"><input type="radio" name="scope" value="all" '+(all?'checked':'')+'><span><strong>All servers</strong><small>Including servers you add later</small></span></label><label class="team-radio"><input type="radio" name="scope" value="some" '+(all?'':'checked')+'><span><strong>Only some servers</strong><small>Pick them below</small></span></label><div class="team-servers" '+(all?'hidden':'')+'>'+data.servers.map(s=>check('srv_'+s.id,' '+esc(s.name),!all&&current.includes(s.id))).join('')+'</div></div>';}
function teamScopeValue(v){if(v.scope!=='some')return 'all';const ids=Object.keys(v).filter(k=>k.startsWith('srv_')&&v[k]===true).map(k=>k.slice(4));if(!ids.length)throw new Error('Pick at least one server, or choose All servers.');return ids;}
function bindTeamScope(){const box=dialog.querySelector('.team-servers');dialog.querySelectorAll('input[name=scope]').forEach(r=>r.onchange=()=>{box.hidden=dialog.querySelector('input[name=scope]:checked').value!=='some';});}
function teamLinkView(r){
 document.querySelector('#dialog-title').textContent='Invite link ready';document.querySelector('#cancel-dialog').hidden=true;
 document.querySelector('#fields').innerHTML='<div class="team-ready"><div class="team-ready-mark" aria-hidden="true">✓</div><p>Send this link to your mod. It works <strong>once</strong> and expires in 7 days.</p><div class="team-link"><input readonly value="'+esc(r.url)+'" aria-label="Invite link"><button type="button" class="primary" data-team-copy="'+esc(r.url)+'">Copy</button></div><p class="help">They open it, sign in with Discord (or their Bumpy login) and accept. They show up on your Team page.</p></div>';
 const button=document.querySelector('#save-dialog');button.textContent='Done';button.disabled=false;
 document.querySelector('#editor').onsubmit=e=>{e.preventDefault();dialog.close();};
 dialog.querySelector('.team-link input').onclick=e=>e.target.select();
}
async function teamAction(action,id,el){
 if(action==='team-invite'){editor('Invite a mod','<p class="help">Choose what they can see. Mods can never change anything, see billing or see account details.</p>'+teamScopeFields('all'),async v=>{const r=await api('/api/team/invites','POST',{servers:teamScopeValue(v)});teamData=null;loadTeam();teamLinkView(r);return {keepOpen:true};},'Create invite link');bindTeamScope();return;}
 if(action==='team-edit'){const m=teamData?.members.find(x=>x.id===id);if(!m)return;editor('What '+m.display_name+' can see',teamScopeFields(m.servers),async v=>{teamData={...await api('/api/team/members/'+id,'PATCH',{servers:teamScopeValue(v)}),loaded:Date.now()};return {message:'Access updated.'};},'Save');bindTeamScope();return;}
 if(action==='team-remove'){const m=teamData?.members.find(x=>x.id===id);if(!confirm('Remove '+(m?.display_name||'this person')+' from your team? They lose access straight away.'))return;el.disabled=true;try{teamData={...await api('/api/team/members/'+id,'DELETE',{}),loaded:Date.now()};render();toast('Removed from your team.');}finally{el.disabled=false;}return;}
 if(action==='team-revoke'){el.disabled=true;try{teamData={...await api('/api/team/invites/'+id,'DELETE',{}),loaded:Date.now()};render();toast('Invite link cancelled. It no longer works.');}finally{el.disabled=false;}return;}
 if(action==='team-leave'){const x=teamData?.shared.find(v=>v.owner_id===id);if(!confirm('Leave '+(x?.owner_name||'this')+'’s team? You’ll need a new invite to see their servers again.'))return;await api('/api/team/leave','POST',{owner_id:id});teamData=null;await refresh();toast('You left the team.');return;}
}
// An invite link was opened: once signed in, show who invited you and what you'll see.
let teamInviteBusy=false;
async function maybeTeamInvite(){
 const code=pendingInvite;if(!code||!data||teamInviteBusy)return;
 pendingInvite='';try{sessionStorage.removeItem('bumpy-team-invite');}catch{}
 if(data.user.role!=='customer'||data.impersonating){toast('Team invites are for customer accounts. Sign in with your own account to accept.');return;}
 teamInviteBusy=true;
 try{
  let v;try{v=await api('/api/team/join?code='+encodeURIComponent(code),'GET',undefined,true);}catch(e){editor('Team invite','<div class="team-invite"><div class="team-invite-mark bad" aria-hidden="true">!</div><p>'+esc(e.message)+'</p></div>',async()=>({}),'OK');document.querySelector('#cancel-dialog').hidden=true;return;}
  if(v.own){toast('That’s your own invite link. Send it to the person you want to add.');return;}
  editor('Join '+v.owner_name+'’s team','<div class="team-invite"><div class="team-invite-mark" aria-hidden="true">👋</div><p><strong>'+esc(v.owner_name)+'</strong> invited you to follow '+(v.servers==='all'?'all their servers':v.count+' of their server'+(v.count===1?'':'s'))+' on Bumpy.</p><ul class="team-can"><li class="yes">See each server’s status, next bump and history</li><li class="no">Change settings, pause or delete anything</li><li class="no">See billing or account details</li></ul></div>',async()=>{const r=await api('/api/team/join','POST',{code});setTeam(r.owner_id);page='overview';return {message:'You joined '+r.owner_name+'’s team. You’re viewing their servers.'};},v.member?'Update my access':'Accept invite');
 }finally{teamInviteBusy=false;}
}
