'use strict';
// Admin "Bots" tab: the public Bumpy bot and the private Bumpy Staff bot. Shows which bot each token belongs to and
// whether it is online, and lets the admin replace a token (admin password required). Tokens are never shown.
let botsState=null,botsLoading=false,botsLoaded=0,botsError='';
function botsLoad(force){if(botsLoading||(!force&&Date.now()-botsLoaded<10000))return;botsLoading=true;api('/api/admin/bots','GET',undefined,true).then(v=>{botsState=v;botsError='';}).catch(e=>botsError=e.message).finally(()=>{botsLoading=false;botsLoaded=Date.now();if(page==='bots')render();});}
function botsPage(){
 botsLoad();
 const head=heading('Bots','The Bumpy bot works in customers’ servers. The staff bot reads messages in your own server only.','<button class="secondary" data-action="bots-restart">Restart bots</button>');
 if(!botsState)return head+'<section class="panel"><div class="panel-body"><p class="help">'+(botsError?esc(botsError):'Loading bots…')+'</p></div></section>';
 const s=botsState,source=b=>b.source==='dashboard'?'Saved here'+(b.saved_at?' · '+new Date(b.saved_at).toLocaleDateString()+(b.saved_by?' by '+esc(b.saved_by):''):''):b.source==='server'?'From the server settings file':'Not set';
 const state=(b,kind)=>!b.configured?'<span class="badge paused">Not set up</span>':b.online?'<span class="badge ready">Online</span>':'<span class="badge retry">Offline</span>';
 const card=(kind,title,about,does)=>{const b=s[kind];return '<section class="panel"><div class="panel-head"><h2>'+title+'</h2>'+state(b,kind)+'</div><div class="panel-body">'+
  '<div class="setting-row"><h3>'+(b.online_name||b.bot_name?esc(b.online_name||b.bot_name):'No bot connected')+'</h3><p>'+about+'</p><p class="help">Token: '+source(b)+(b.online_id||b.bot_id?' · Bot ID '+esc(b.online_id||b.bot_id):'')+'</p>'+
  '<div class="actions"><button class="'+(b.configured?'secondary':'primary')+'" data-action="bots-token" data-id="'+kind+'">'+(b.configured?'Replace token':'Add token')+'</button>'+(b.source==='dashboard'&&(kind==='staff'||s.main_fallback)?'<button class="secondary" data-action="bots-remove" data-id="'+kind+'">Remove</button>':'')+'</div></div>'+
  '<div class="setting-row"><h3>What it does</h3><p>'+does+'</p></div></div></section>';};
 const intentNote=s.split?'<div class="banner"><span><strong>Staff bot is on.</strong> The Bumpy bot no longer needs Message Content. Turn off <strong>Message Content Intent</strong> on the Bumpy app in the Discord Developer Portal. Keep it on for the staff bot.</span></div>':'<div class="banner"><span><strong>No staff bot yet.</strong> The Bumpy bot reads reviews and staff commands itself, so it still needs <strong>Message Content Intent</strong>. Don’t turn it off until a staff bot is online here.</span></div>';
 return head+intentNote+'<div class="settings-grid">'+
  card('main','Bumpy bot','The public bot customers add to their servers.','Join tasks and ✅ reactions, server setup and roles, billing DMs, alerts and the login channel.')+
  card('staff','Staff bot','Private bot in your Bumpy server only (Public Bot off, Message Content on).','Reads #reviews for the website, “done” replies, <code>!joins</code> and <code>!addcustomer</code>.')+
  '</div>';
}
async function botsAction(action,kind){
 const name=kind==='staff'?'staff bot':'Bumpy bot',pw='<label>Your admin password<input name="password" type="password" autocomplete="current-password" required></label>';
 const run=async body=>{botsState=await api('/api/admin/bots','POST',body);botsLoaded=Date.now();setTimeout(()=>botsLoad(true),6000);return {message:body.action==='remove'?'Token removed. Bots restarted.':body.action==='restart'?'Bots restarting.':'Token saved. Bots restarting.'};};
 if(action==='bots-token')return editor((botsState?.[kind]?.configured?'Replace ':'Add ')+name+' token','<p class="help">Discord Developer Portal → your '+(kind==='staff'?'Bumpy Staff':'Bumpy')+' application → Bot → Reset Token, then paste it here. Bumpy checks it with Discord, saves it encrypted and restarts the bots (about 10 seconds). It is never shown again.</p><label>Bot token<input name="token" type="password" autocomplete="off" spellcheck="false" required></label>'+pw,f=>run({kind,token:f.token,password:f.password}),'Save and restart');
 if(action==='bots-remove')return editor('Remove '+name+' token','<p class="help">'+(kind==='staff'?'The staff bot goes offline and the Bumpy bot reads reviews and commands again. Turn Message Content Intent back on for the Bumpy app first, or it can’t sign in.':'The Bumpy bot goes back to the token in the server settings file.')+'</p>'+pw,f=>run({kind,action:'remove',password:f.password}),'Remove');
 if(action==='bots-restart')return editor('Restart bots','<p class="help">Both bots sign out and back in (about 10 seconds). Bumping is not affected.</p>'+pw,f=>run({kind:'main',action:'restart',password:f.password}),'Restart');
}
