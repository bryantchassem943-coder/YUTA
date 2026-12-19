/* Lifetime : contacts, invitations, notifications push */
const CT=(()=>{
let list=[],reqs=[];
const nm=u=>((u.firstName||'')+' '+(u.lastName||'')).trim()||'Contact';
const api=async(m,u,b)=>{const r=await fetch(u,{method:m,headers:hdr(),body:b?JSON.stringify(b):undefined});const d=await r.json().catch(()=>({}));if(!d.success)throw new Error(d.message||'Action impossible');return d.data};
async function sync(){try{const d=await api('GET','/api/contacts');list=d.contacts||[];reqs=d.requests||[];draw();if(window.render)render()}catch(e){}}
function draw(){const el=$('reqs');if(!el)return;
el.innerHTML=reqs.length?`<button class="row reqb" id="reqo"><span class="reqi">${ic('user',22)}</span><div class="b"><b>Invitations (${reqs.length})</b><small>${E(reqs.slice(0,3).map(nm).join(', '))}</small></div></button>`:'';
if($('reqo'))$('reqo').onclick=openReqs}
function openReqs(){if(!reqs.length)return closeSheet();
sheet(`<h2>Invitations</h2>${reqs.map(r=>`<div class="row" data-r="${r.id}">${ava(r.id,nm(r),r.avatar,44,true)}<div class="b"><b>${E(nm(r))}</b><small>veut discuter avec toi</small></div><button class="btn" data-a="accept" style="width:auto;padding:8px 12px">Accepter</button><button class="btn alt" data-a="decline" style="width:auto;padding:8px 12px">Refuser</button></div>`).join('')}<p class="mut" style="font-size:12px;margin:10px 2px 0">Tant que tu n’as pas accepté, la personne ne peut pas t’écrire.</p>`);
document.querySelectorAll('#sh [data-a]').forEach(b=>b.onclick=async()=>{const id=b.closest('[data-r]').dataset.r;try{await api('PUT','/api/contacts/requests/'+id,{action:b.dataset.a});toast(b.dataset.a==='accept'?'Contact ajouté':'Invitation refusée');await sync();if(window.load)load();reqs.length?openReqs():closeSheet()}catch(e){toast(e.message)}})}
async function addPhone(v){const d=await api('POST','/api/contacts/by-phone',{phone:v});await sync();return d}
function looksPhone(q){return /^\+?[\d\s().-]{7,18}$/.test(q)&&q.replace(/\D/g,'').length>=7}
function fixPhone(q){const t=q.replace(/[\s().-]/g,'');return t.startsWith('+')?t:t.startsWith('00')?'+'+t.slice(2):'+237'+t.replace(/^0+/,'')}
function row(u){return `<button class="row" data-oc="${u.id}" data-n="${E(nm(u))}" data-a="${E(u.avatar||'')}" style="width:100%;text-align:left">${ava(u.id,nm(u),u.avatar,44,true)}<div class="b"><b>${E(nm(u))}</b></div></button>`}
/* Recherche : mes contacts, ou un numéro à ajouter */
function onSearch(q){const f=$('found');if(!f)return;q=q.trim();if(q.length<2){f.innerHTML='';return}
const lq=q.toLowerCase(),m=list.filter(u=>nm(u).toLowerCase().includes(lq)).slice(0,20);
let h=m.length?'<h3>Contacts</h3>'+m.map(row).join(''):'';
if(looksPhone(q))h+=`<button class="row" id="addph" style="width:100%;text-align:left"><span class="reqi">${ic('plus',22)}</span><div class="b"><b>Ajouter ce numéro</b><small>${E(fixPhone(q))}</small></div></button>`;
else if(!m.length)h+='<p class="mut" style="padding:10px 4px;font-size:13px">Pour écrire à quelqu’un, entre son numéro de téléphone ou invite-le avec ton lien.</p>';
f.innerHTML=h;if($('addph'))$('addph').onclick=async()=>{try{const u=await addPhone(fixPhone(q));$('q').value='';f.innerHTML='';render();openChat(u.id,nm(u),u.avatar||'')}catch(e){toast(e.message)}}}
/* Nouvelle discussion */
function newChat(){
sheet(`<h2>Nouvelle discussion</h2><div style="display:flex;gap:8px;margin-top:10px"><input id="ctp" type="tel" inputmode="tel" placeholder="Numéro (ex. 6 90 00 00 00)" style="margin:0"><button class="btn" id="ctg" style="width:auto;padding:0 16px">OK</button></div>
<div class="grp" style="margin-top:10px"><button class="item" id="ctn" style="width:100%">${ic('users',22)}<span>Nouveau groupe</span></button><button class="item" id="cti" style="width:100%">${ic('link',22)}<span>Inviter un ami avec mon lien</span></button></div>
<h3>Mes contacts</h3><div style="max-height:40vh;overflow:auto">${list.length?list.map(row).join(''):'<p class="mut" style="padding:8px 2px">Aucun contact pour l’instant. Ajoute quelqu’un avec son numéro ou envoie-lui ton lien.</p>'}</div>`);
$('ctg').onclick=async()=>{const v=$('ctp').value.trim();if(!looksPhone(v))return toast('Entre un numéro valide');try{const u=await addPhone(fixPhone(v));closeSheet();openChat(u.id,nm(u),u.avatar||'')}catch(e){toast(e.message)}};
$('ctn').onclick=()=>{closeSheet();newGroup()};$('cti').onclick=()=>{closeSheet();invite()}}
/* Lien d'invitation signé */
async function invite(){let code=me.id;try{code=(await api('GET','/api/contacts/invite-code')).code}catch(e){}
shareSheet({title:'Inviter des amis',hint:'Ils créent leur compte avec leur numéro et vous devenez contacts automatiquement.',text:'Rejoins-moi sur Lifetime : La vie se partage ici.',url:location.origin+'/?invite='+code})}
async function redeem(code){try{return await api('POST','/api/contacts/redeem',{code})}catch(e){return null}}
async function inviter(code){try{const r=await fetch('/api/contacts/invite/'+encodeURIComponent(code));const d=await r.json();return d.success?d.data:null}catch(e){return null}}
/* Invitation depuis un profil */
async function request(id){try{const d=await api('POST','/api/contacts/requests',{userId:id});toast(d.status==='contact'?'Vous êtes maintenant en contact':'Invitation envoyée');sync();return d.status}catch(e){toast(e.message);return null}}
/* Notifications push */
const b64=s=>{const p='='.repeat((4-s.length%4)%4),r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from([...r].map(c=>c.charCodeAt(0)))};
const pushOK=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function pushOn(){try{if(!pushOK())return false;const k=(await(await fetch('/api/push/key')).json()).data;if(!k||!k.key)return false;
if(Notification.permission==='default')await Notification.requestPermission();if(Notification.permission!=='granted')return false;
const reg=await navigator.serviceWorker.ready;let s=await reg.pushManager.getSubscription();if(!s)s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(k.key)});
await api('POST','/api/push/subscribe',s.toJSON());localStorage.setItem('lt_push','1');return true}catch(e){return false}}
async function pushOff(){try{localStorage.removeItem('lt_push');if(!pushOK())return;const reg=await navigator.serviceWorker.ready,s=await reg.pushManager.getSubscription();if(s){await fetch('/api/push/unsubscribe',{method:'POST',headers:hdr(),body:JSON.stringify({endpoint:s.endpoint})}).catch(()=>{});await s.unsubscribe()}}catch(e){}}
function pushBanner(){if(!pushOK()||!token||localStorage.getItem('lt_push')==='1')return;
if(Notification.permission==='granted'){pushOn();return}
if(Notification.permission==='denied'||localStorage.getItem('lt_push_no'))return;
const el=$('pushb');if(!el)return;el.hidden=false;
el.innerHTML=`<span>${ic('bell',20)}</span><div class="b"><b>Active les notifications</b><small>Pour recevoir messages et appels même fermée</small></div><button class="btn" id="pyes" style="width:auto;padding:8px 12px">Activer</button><button id="pno" aria-label="Plus tard">${ic('close',18)}</button>`;
$('pyes').onclick=async()=>{el.hidden=true;toast(await pushOn()?'Notifications activées':'Notifications refusées')};
$('pno').onclick=()=>{el.hidden=true;localStorage.setItem('lt_push_no','1')}}
/* Ouverture depuis une notification */
function openUrl(u){try{const p=new URL(u,location.origin).searchParams,c=+p.get('chat'),g=+p.get('group');if(c){const x=list.find(u=>u.id===c);openChat(c,x?nm(x):'Discussion',x&&x.avatar||'')}else if(g){const x=(window.groupsList||[]).find(u=>u.id===g);openChat(g,x?x.name:'Groupe',x&&x.avatar||'','group')}}catch(e){}}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='open')openUrl(e.data.url)});
return{sync,onSearch,newChat,invite,redeem,inviter,request,pushOn,pushOff,pushBanner,openUrl,get list(){return list},nm}
})();
window.CT=CT;
