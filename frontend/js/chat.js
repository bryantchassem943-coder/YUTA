/* Conversations : privées, groupes et assistant Lama (écran intégré, messages gardés hors ligne) */
let cur=null,msgs=[],rec=null,chunks=[],rt;
const LKV=/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/video\/upload\/[A-Za-z0-9_\-.\/,%]+$/;
const CALLRE=/^::call::(audio|video):(ended|missed|declined):(\d{1,6})$/;
const ob=()=>{try{return JSON.parse(localStorage.getItem('lamello_out')||'[]')}catch(e){return[]}};
const mkey=c=>{c=c||cur;return 'u'+me.id+'/m/'+c.type+'/'+c.id},lkey=()=>'lamello_lama_'+me.id;
const pendingFor=c=>ob().filter(o=>o.to===c.id&&(o.type||'dm')===c.type).map(o=>({sender_id:me.id,content:o.content,created_at:o.t,pending:true}));
const dur=s=>{s=+s;return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
function bub(m,i){const mine=m.sender_id===me.id,c=m.content,k=CALLRE.exec(c||'');
if(k){const mo=k[1]==='video'?'vidéo':'audio';return `<div class="sys">${ic(k[1]==='video'?'video':'phone',15)}<span>${k[2]==='ended'?'Appel '+mo+' · '+dur(k[3]):k[2]==='missed'?(mine?'Appel '+mo+' sans réponse':'Appel '+mo+' manqué'):'Appel '+mo+' refusé'}</span></div>`}
let h;if(c==null)h='<i class="mut">Message supprimé</i>';else if(c===''||c==='data:media')h='<i class="mut">Média non téléchargé : ouvre la conversation avec une connexion</i>';
else if(LKV.test(c))h=`<video controls playsinline preload="metadata" src="${E(vurl(c,'f_auto,q_auto,w_480'))}" style="max-width:240px;border-radius:12px;display:block"></video>`;
else h=lkRenderMedia(c,'openImg','max-width:230px','max-width:230px;border-radius:12px;display:block','').replace(/\n/g,'<br>');
const who=cur&&cur.type==='group'&&!mine?`<b class="sn">${E(m.senderName||'')}</b>`:'';
const act=mine&&m.id&&c!=null&&cur&&cur.type!=='ai'?` data-mi="${i}"`:'';
return `<div class="mb ${mine?'me':''}"${act}>${who}${h}<small class="${mine&&m.is_read?'rd':''}">${when(m.created_at)}${m.pending?' · en attente':mine&&m.id&&cur&&cur.type==='dm'?' '+ic(m.is_read?'checks':'check',15):''}</small></div>`}
function drawChat(){const b=$('cm');b.innerHTML=msgs.length?msgs.map(bub).join(''):'<p class="empty">Dis bonjour</p>';b.scrollTop=b.scrollHeight}
function head(){const ai=cur.type==='ai';$('cn').innerHTML=(ai?`<span class="ava" style="width:38px;height:38px;background:var(--acc)">${ic('sparkle',20)}</span>`:ava(cur.id,cur.name,cur.av,38))+`<div style="min-width:0"><b>${E(cur.name)}</b><br><small style="opacity:.7">${ai?'Assistant IA':cur.type==='group'?'Groupe':(presence[cur.id]?'En ligne':'')}</small></div>`;
$('ccall').hidden=$('cvid').hidden=ai;$('cinfo').hidden=cur.type!=='group';$('cph').hidden=$('cmic').hidden=ai;$('cbn').hidden=true}
/* Lama */
function loadLama(){let h=[];try{h=JSON.parse(localStorage.getItem(lkey())||'[]')}catch(e){}msgs=h.map(x=>({sender_id:x.role==='user'?me.id:0,content:x.content,created_at:x.t}));
if(!msgs.length)msgs=[{sender_id:0,content:'Bonjour, je suis Lama, l’assistante de Lifetime. Je peux t’aider à trouver des produits, suivre une commande ou répondre à tes questions.',created_at:new Date().toISOString()}]}
async function sendLama(text){let h=[];try{h=JSON.parse(localStorage.getItem(lkey())||'[]')}catch(e){}h.push({role:'user',content:text,t:new Date().toISOString()});h=h.slice(-40);localStorage.setItem(lkey(),JSON.stringify(h));loadLama();msgs.push({sender_id:0,content:'Lama écrit…',created_at:new Date().toISOString()});drawChat();
try{const d=await(await fetch('/api/assistant/chat',{method:'POST',headers:hdr(),body:JSON.stringify({messages:h.slice(-20).map(x=>({role:x.role,content:x.content}))})})).json();
if(d.success){h.push({role:'assistant',content:d.data.reply,t:new Date().toISOString()});localStorage.setItem(lkey(),JSON.stringify(h.slice(-40)))}else toast(d.message||'Lama est indisponible pour le moment')}catch(e){toast('Connexion indisponible')}
if(cur&&cur.type==='ai'){loadLama();drawChat()}}
/* Ouverture, synchronisation, envoi */
async function openChat(id,name,av,type){if(window.matchMedia&&matchMedia('(min-width:900px)').matches&&document.body.dataset.tab!=='chats')show('chats');cur={type:type||'dm',id,name,av:av||''};$('chat').hidden=false;document.body.style.overflow='hidden';head();
if(cur.type==='ai'){loadLama();drawChat();return}
const c0=cur;msgs=(await KV.get(mkey()))||[];if(cur!==c0)return;msgs=msgs.concat(pendingFor(cur));drawChat();await syncChat();if(cur&&cur.type==='group'&&window.refreshCallBanner)refreshCallBanner()}
function closeChat(){$('chat').hidden=true;document.body.style.overflow='';cur=null;load()}
async function syncChat(){if(!cur||cur.type==='ai')return;const c=cur;try{const r=await fetch(c.type==='group'?'/api/groups/'+c.id+'/messages':'/api/messages/'+c.id,{headers:hdr()});if(r.status==401)return logout();if(r.status==404){toast('Groupe introuvable');return closeChat()}
if(!r.ok){setOff(true);return}const dj=(await r.json()).data;if(!Array.isArray(dj))return;const d=dj;if(!cur||cur.type!==c.type||cur.id!==c.id)return;msgs=d.concat(pendingFor(c));drawChat();
KV.set(mkey(c),d.slice(-200))}catch(e){}}
async function sendMsg(content){if(!cur||!content)return;const c=cur;if(c.type==='ai')return sendLama(content);const g=c.type==='group';
try{const r=await fetch(g?'/api/groups/'+c.id+'/messages':'/api/messages',{method:'POST',headers:hdr(),body:JSON.stringify(g?{content}:{receiver_id:c.id,content})});const d=await r.json();if(!d.success){toast(d.message||'Envoi impossible');return}await syncChat()}
catch(e){if(content.length<20000){const o=ob();o.push({to:c.id,type:c.type,content,t:new Date().toISOString()});localStorage.setItem('lamello_out',JSON.stringify(o));msgs.push({sender_id:me.id,content,created_at:new Date().toISOString(),pending:true});drawChat();toast('Hors ligne : message en attente d’envoi')}else toast('Hors ligne : média non envoyé')}}
async function flushOut(){const o=ob();if(!o.length||!token)return;const rest=[];for(const m of o){try{const g=m.type==='group';const r=await fetch(g?'/api/groups/'+m.to+'/messages':'/api/messages',{method:'POST',headers:hdr(),body:JSON.stringify(g?{content:m.content}:{receiver_id:m.to,content:m.content})});if(r.status>=500)rest.push(m)}catch(e){rest.push(m)}}localStorage.setItem('lamello_out',JSON.stringify(rest));if(cur)syncChat();load()}
/* Interface */
$('cb').innerHTML=ic('back',24);$('ccall').innerHTML=ic('phone',22);$('cvid').innerHTML=ic('video',22);$('cinfo').innerHTML=ic('info',22);$('cph').innerHTML=ic('clip',22);$('cmic').innerHTML=ic('mic',22);$('csd').innerHTML=ic('send',22);
$('csd').onclick=async()=>{const t=$('ct').value.trim();if(!t)return;$('ct').value='';await sendMsg(t)};$('ct').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('csd').click()}};
$('cb').onclick=closeChat;$('cph').onclick=()=>$('cfile').click();$('cinfo').onclick=()=>window.groupInfo&&groupInfo();
$('ccall').onclick=()=>cur&&startCall(cur.type,cur.id,'audio',cur.name);$('cvid').onclick=()=>cur&&startCall(cur.type,cur.id,'video',cur.name);
$('cfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{
if(f.type.startsWith('image/'))return sendMsg(await shrink(f));
if(f.type.startsWith('video/')){if(f.size>60*1048576)return toast('Vidéo trop lourde (60 Mo maximum)');if(await vdur(f)>90)return toast('Vidéo trop longue (90 secondes maximum)');const u=await cloudUp(f,'video',p=>toast('Envoi '+p+' %'));return sendMsg(u)}
toast('Choisis une photo ou une vidéo')}catch(x){toast(x.message||'Envoi impossible')}};
$('cmic').onclick=async()=>{if(rec){rec.stop();return}if(!window.MediaRecorder||!navigator.mediaDevices)return toast('Micro non pris en charge ici');
try{const st=await navigator.mediaDevices.getUserMedia({audio:true});chunks=[];rec=new MediaRecorder(st);rec.ondataavailable=e=>chunks.push(e.data);
rec.onstop=async()=>{st.getTracks().forEach(t=>t.stop());const b=new Blob(chunks,{type:rec.mimeType});rec=null;$('cmic').innerHTML=ic('mic',22);clearTimeout(rt);if(b.size>4e6)return toast('Message vocal trop long');
sendMsg(await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(b)}))};rec.start();$('cmic').innerHTML=ic('stop',22);rt=setTimeout(()=>rec&&rec.stop(),60000)}catch(e){toast('Micro refusé')}};
$('cm').onclick=e=>{const b=e.target.closest('[data-mi]');if(!b||!cur)return;const m=msgs[+b.dataset.mi],c=m.content,ed=cur.type==='dm'&&!/^(data:|https:)/.test(c);
sheet(`<h2>Message</h2>${ed?'<button class="btn alt" id="ame" style="margin-top:10px">Modifier</button>':''}<button class="btn alt" style="margin-top:8px" id="amd">Supprimer</button>`);
if(ed)$('ame').onclick=async()=>{closeSheet();const t=prompt('Modifier le message',c);if(!t||t===c)return;const r=await(await fetch('/api/messages/'+m.id,{method:'PUT',headers:hdr(),body:JSON.stringify({content:t})})).json();if(!r.success)toast(r.message||'Modification impossible');syncChat()};
$('amd').onclick=async()=>{closeSheet();if(!confirm('Supprimer ce message ?'))return;const u=cur.type==='group'?'/api/groups/'+cur.id+'/messages/'+m.id:'/api/messages/'+m.id;const r=await(await fetch(u,{method:'DELETE',headers:hdr()})).json();if(!r.success)toast(r.message||'Suppression impossible');syncChat()}};
document.addEventListener('click',e=>{const mu=e.target.closest('[data-mu]');if(mu)return openMV(+mu.dataset.mu);const o=e.target.closest('[data-oc]');if(o)return openChat(+o.dataset.oc,o.dataset.n,o.dataset.a||'','dm');const g=e.target.closest('[data-og]');if(g)return openChat(+g.dataset.og,g.dataset.n,'','group');if(e.target.closest('[data-lama]'))return openChat(0,'Lama','','ai');const m=e.target.closest('[data-mg]');if(m)openMV(+m.dataset.mg)});

/* Prélecture légère des conversations récentes : elles restent lisibles hors connexion (texte seulement, sans marquer comme lu) */
let pfT=0;
async function prefetchChats(){const n=navigator.connection||{};if(!token||n.saveData||/2g/.test(n.effectiveType||'')||Date.now()-pfT<120000)return;pfT=Date.now();
const items=[];convs.forEach(c=>items.push({type:'dm',id:c.other_user,at:c.last_time}));(groupsList||[]).forEach(g=>items.push({type:'group',id:g.id,at:g.lastTime}));items.sort((a,b)=>new Date(b.at)-new Date(a.at));
for(const it of items.slice(0,10)){if(cur&&cur.type===it.type&&cur.id===it.id)continue;const key=mkey(it),cached=(await KV.get(key))||[];if(cached.length&&new Date(cached[cached.length-1].created_at)>=new Date(it.at))continue;
try{const r=await fetch((it.type==='group'?'/api/groups/'+it.id+'/messages':'/api/messages/'+it.id)+'?lite=1',{headers:hdr()});if(!r.ok)continue;const d=(await r.json()).data||[],by=new Map(cached.map(m=>[m.id,m]));
KV.set(key,d.map(m=>{const o=by.get(m.id);return m.content==='data:media'&&o&&o.content&&o.content!=='data:media'?o:m}).slice(-200))}catch(e){return}}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('ov').hidden)closeSheet();else if(cur)closeChat()}});
