/* Lifetime : contacts, invitations, notifications push */
const CT=(()=>{
let list=[],reqs=[],acc=[];
const nm=u=>((u.firstName||'')+' '+(u.lastName||'')).trim()||'Contact';
const api=async(m,u,b)=>{const r=await fetch(u,{method:m,headers:hdr(),body:b?JSON.stringify(b):undefined});const d=await r.json().catch(()=>({}));if(!d.success)throw new Error(d.message||'Action impossible');return d.data};
async function sync(){try{const d=await api('GET','/api/contacts');list=d.contacts||[];reqs=d.requests||[];acc=d.accepted||[];draw();if(window.render)render()}catch(e){}}
const seenA=()=>{try{return JSON.parse(localStorage.getItem('lt_acc_seen')||'[]')}catch(e){return[]}};
function draw(){const el=$('reqs');if(!el)return;
const sn=seenA(),na=acc.filter(a=>!sn.includes(a.requestId));
el.innerHTML=(reqs.length?`<button class="row reqb" id="reqo"><span class="reqi">${ic('user',22)}</span><div class="b"><b>Invitations (${reqs.length})</b><small>${E(reqs.slice(0,3).map(nm).join(', '))}</small></div></button>`:'')
+na.map(a=>`<button class="row reqb" data-ac="${a.requestId}">${ava(a.id,nm(a),a.avatar,44,true)}<div class="b"><b>${E(nm(a))}</b><small>a accepté ton invitation · Vous pouvez maintenant discuter</small></div></button>`).join('');
if($('reqo'))$('reqo').onclick=openReqs;
el.querySelectorAll('[data-ac]').forEach(b=>b.onclick=()=>{const id=+b.dataset.ac,a=acc.find(x=>x.requestId===id);try{localStorage.setItem('lt_acc_seen',JSON.stringify(seenA().concat(id).slice(-50)))}catch(e){}draw();if(a)openChat(a.id,nm(a),a.avatar||'')})}
function openReqs(){if(!reqs.length)return closeSheet();
sheet(`<h2>Invitations</h2>${reqs.map(r=>`<div class="row" data-r="${r.requestId}">${ava(r.id,nm(r),r.avatar,44,true)}<div class="b"><b>${E(nm(r))}</b><small>veut discuter avec toi</small></div><button class="btn" data-a="accept" style="width:auto;padding:8px 12px">Accepter</button><button class="btn alt" data-a="decline" style="width:auto;padding:8px 12px">Refuser</button></div>`).join('')}<p class="mut" style="font-size:12px;margin:10px 2px 0">Tant que tu n’as pas accepté, la personne ne peut pas t’écrire.</p>`);
document.querySelectorAll('#sh [data-a]').forEach(b=>b.onclick=async()=>{const id=b.closest('[data-r]').dataset.r;try{await api('PUT','/api/contacts/requests/'+id,{action:b.dataset.a});toast(b.dataset.a==='accept'?'Contact ajouté':'Invitation refusée');await sync();if(window.load)load();reqs.length?openReqs():closeSheet()}catch(e){tErr(e)}})}
async function addPhone(v,name){let d;try{d=await api('POST','/api/contacts/by-phone',{phone:v})}catch(e){if(/Aucun compte/i.test(e.message)){notOnApp(v,name||'');throw Object.assign(new Error(''),{silent:1})}throw e}await sync();return d}
const tErr=e=>{if(!e.silent)toast(e.message)};
/* Ajouter un contact : nom + numéro */
function addContact(){
sheet(`<h2>Ajouter un contact</h2><input id="acn" placeholder="Nom (ex. Marie)" autocomplete="off" style="margin:10px 0 0"><input id="acp" type="tel" inputmode="tel" placeholder="Numéro (ex. 6 90 00 00 00)" style="margin:10px 0"><button class="btn" id="acg" style="width:100%">Continuer</button><p class="mut" style="font-size:12px;margin:10px 2px 0">Si la personne est sur Lifetime, tu peux lui écrire tout de suite. Sinon, tu pourras l’inviter par WhatsApp, Telegram ou SMS.</p>`);
$('acg').onclick=async()=>{const name=$('acn').value.trim(),v=$('acp').value.trim();if(!looksPhone(v))return toast('Entre un numéro valide');
try{const u=await addPhone(fixPhone(v),name);closeSheet();openChat(u.id,nm(u),u.avatar||'')}catch(e){tErr(e)}}}
/* Numéro pas encore inscrit : proposer d'envoyer une invitation */
async function notOnApp(phone,name){let url=location.origin;try{url=location.origin+'/?invite='+(await api('GET','/api/contacts/invite-code')).code}catch(e){}
const msg='Salut'+(name?' '+name:'')+' ! Rejoins-moi sur Lifetime : La vie se partage ici. '+url,digits=phone.replace(/\D/g,''),q=encodeURIComponent(msg);
sheet(`<h2>Pas encore sur Lifetime</h2><p style="margin:10px 0">${E(name||phone)} n’a pas encore de compte avec ce numéro. Envoie-lui une invitation : dès qu’elle crée son compte avec ton lien, vous êtes en contact.</p>
<div class="grp"><a class="item" target="_blank" rel="noopener" href="https://wa.me/${digits}?text=${q}" style="display:flex;gap:12px;align-items:center">${ic('send',22)}<span>Inviter sur WhatsApp</span></a>
<a class="item" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(msg.replace(' '+url,''))}" style="display:flex;gap:12px;align-items:center">${ic('send',22)}<span>Inviter sur Telegram</span></a>
<a class="item" href="sms:${E(phone)}?&body=${q}" style="display:flex;gap:12px;align-items:center">${ic('mail',22)}<span>Inviter par SMS</span></a>
<button class="item" id="nof" style="width:100%">${ic('link',22)}<span>Autres applications ou copier le lien</span></button></div>`);
$('nof').onclick=async()=>{try{if(navigator.share){await navigator.share({text:msg})}else{await navigator.clipboard.writeText(msg);toast('Invitation copiée')}}catch(e){}}}
function looksPhone(q){return /^\+?[\d\s().-]{7,18}$/.test(q)&&q.replace(/\D/g,'').length>=7}
function fixPhone(q){const t=q.replace(/[\s().-]/g,'');return t.startsWith('+')?t:t.startsWith('00')?'+'+t.slice(2):'+237'+t.replace(/^0+/,'')}
function row(u){return `<button class="row" data-oc="${u.id}" data-n="${E(nm(u))}" data-a="${E(u.avatar||'')}" style="width:100%;text-align:left">${ava(u.id,nm(u),u.avatar,44,true)}<div class="b"><b>${E(nm(u))}</b></div></button>`}
/* Recherche : mes contacts, ou un numéro à ajouter */
function onSearch(q){const f=$('found');if(!f)return;q=q.trim();if(q.length<2){f.innerHTML='';return}
const lq=q.toLowerCase(),m=list.filter(u=>nm(u).toLowerCase().includes(lq)).slice(0,20);
let h=m.length?'<h3>Contacts</h3>'+m.map(row).join(''):'';
if(looksPhone(q))h+=`<button class="row" id="addph" style="width:100%;text-align:left"><span class="reqi">${ic('plus',22)}</span><div class="b"><b>Ajouter ce numéro</b><small>${E(fixPhone(q))}</small></div></button>`;
else if(!m.length)h+='<p class="mut" style="padding:10px 4px;font-size:13px">Pour écrire à quelqu’un, entre son numéro de téléphone ou invite-le avec ton lien.</p>';
f.innerHTML=h;if($('addph'))$('addph').onclick=async()=>{try{const u=await addPhone(fixPhone(q));$('q').value='';f.innerHTML='';render();openChat(u.id,nm(u),u.avatar||'')}catch(e){tErr(e)}}}
/* Nouvelle discussion */
function newChat(){
sheet(`<h2>Nouvelle discussion</h2><div style="display:flex;gap:8px;margin-top:10px"><input id="ctp" type="tel" inputmode="tel" placeholder="Numéro (ex. 6 90 00 00 00)" style="margin:0"><button class="btn" id="ctg" style="width:auto;padding:0 16px">OK</button></div>
<div class="grp" style="margin-top:10px"><button class="item" id="cta" style="width:100%">${ic('plus',22)}<span>Ajouter un contact</span></button><button class="item" id="ctn" style="width:100%">${ic('users',22)}<span>Nouveau groupe</span></button><button class="item" id="ctf" style="width:100%">${ic('search',22)}<span>Rechercher des contacts</span></button><button class="item" id="cti" style="width:100%">${ic('link',22)}<span>Inviter un ami avec mon lien</span></button></div>
<h3>Mes contacts</h3><div style="max-height:40vh;overflow:auto">${list.length?list.map(row).join(''):'<p class="mut" style="padding:8px 2px">Aucun contact pour l’instant. Ajoute quelqu’un avec son numéro ou envoie-lui ton lien.</p>'}</div>`);
$('ctg').onclick=async()=>{const v=$('ctp').value.trim();if(!looksPhone(v))return toast('Entre un numéro valide');try{const u=await addPhone(fixPhone(v));closeSheet();openChat(u.id,nm(u),u.avatar||'')}catch(e){tErr(e)}};
$('cta').onclick=()=>addContact();$('ctf').onclick=()=>people();$('ctn').onclick=()=>{closeSheet();newGroup()};$('cti').onclick=()=>{closeSheet();invite()}}
/* Annuaire : trouver des personnes */
let pt=0;
function people(){sheet(`<h2>Rechercher des contacts</h2><input id="pq" placeholder="Nom ou numéro de téléphone" autocomplete="off" style="margin:10px 0"><div id="pl" style="max-height:52vh;overflow:auto"></div><p class="mut" style="font-size:12px;margin:8px 2px 0">Cherche par nom (3 lettres minimum) ou tape un numéro. Invite la personne : elle accepte, puis vous pouvez discuter. Les vendeurs sont joignables directement.</p>`);
const go=async()=>{const q=$('pq').value.trim();let d=[];
if(looksPhone(q)){$('pl').innerHTML=`<button class="row" id="pph" style="width:100%;text-align:left"><span class="reqi">${ic('plus',22)}</span><div class="b"><b>Ajouter ce numéro</b><small>${E(fixPhone(q))}</small></div></button>`;$('pph').onclick=async()=>{try{const u=await addPhone(fixPhone(q));closeSheet();openChat(u.id,nm(u),u.avatar||'')}catch(e){tErr(e)}};return}
if(q.length>0&&q.length<3){$('pl').innerHTML='<p class="mut" style="padding:10px 2px">Tape au moins 3 lettres.</p>';return}
try{d=await api('GET','/api/contacts/people?q='+encodeURIComponent(q))}catch(e){$('pl').innerHTML='<p class="mut">Connexion indisponible</p>';return}
$('pl').innerHTML=d.length?d.map(u=>`<div class="ppl" data-u="${u.id}">${ava(u.id,nm(u),u.avatar,44,true)}<div class="b"><b>${E(nm(u))}</b><small>${u.seller?'Vendeur':u.contact?'Contact':'Sur Lifetime'}</small></div><button class="btn${u.canWrite?'':' alt'}" data-pa style="width:auto;padding:8px 14px"${u.pending?' disabled':''}>${u.canWrite?'Écrire':u.pending?'Invitation envoyée':'Inviter'}</button></div>`).join(''):'<p class="mut" style="padding:10px 2px">Personne trouvé. Les personnes n’apparaissent que si elles ont activé l’option dans leurs réglages.</p>';
$('pl').querySelectorAll('[data-pa]').forEach(b=>b.onclick=async()=>{const w=b.closest('[data-u]'),u=d.find(x=>x.id===+w.dataset.u);if(u.canWrite){closeSheet();return openChat(u.id,nm(u),u.avatar||'')}const st=await request(u.id);if(st==='contact'){closeSheet();openChat(u.id,nm(u),u.avatar||'')}else if(st==='pending'){b.textContent='Invitation envoyée';b.disabled=true}})};
$('pq').oninput=()=>{clearTimeout(pt);pt=setTimeout(go,300)};go()}
/* Installer l'application */
let deferred=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;installUI()});addEventListener('appinstalled',()=>{deferred=null;installUI()});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream;
async function install(){if(deferred){deferred.prompt();try{await deferred.userChoice}catch(e){}deferred=null;installUI();return}
sheet(`<h2>Installer Lifetime</h2><p style="margin:10px 0">${ios()?'Dans Safari, touche le bouton <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>.':'Dans Chrome, ouvre le menu <b>⋮</b> en haut à droite, puis touche <b>Installer l’application</b> (ou <b>Ajouter à l’écran d’accueil</b>).'}</p><p class="mut" style="font-size:12px">Ouvre le lien dans Chrome (pas dans WhatsApp ou Facebook) pour voir cette option.</p>`)}
function installUI(){if(standalone()||window.LT_NATIVE||/; wv\)/.test(navigator.userAgent)){const a=$('instA');if(a)a.hidden=true;const b=$('instb');if(b)b.hidden=true;return}const a=$('instA');if(a){a.hidden=false;a.innerHTML=`<button class="btn" id="instBtn">${ic('download',20)} Installer l’application</button>`;$('instBtn').onclick=install}
const b=$('instb');if(b&&token&&!localStorage.getItem('lt_inst_no')){b.hidden=false;b.innerHTML=`<span>${ic('download',20)}</span><div class="b"><b>Installe Lifetime</b><small>Icône sur l’écran d’accueil, plus rapide</small></div><button class="btn" id="iyes" style="width:auto;padding:8px 12px">Installer</button><button id="ino" aria-label="Plus tard">${ic('close',18)}</button>`;$('iyes').onclick=install;$('ino').onclick=()=>{b.hidden=true;localStorage.setItem('lt_inst_no','1')}}}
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
function pushBanner(){if(window.LT_NATIVE||!pushOK()||!token||localStorage.getItem('lt_push')==='1')return;
if(Notification.permission==='granted'){pushOn();return}
if(Notification.permission==='denied'||localStorage.getItem('lt_push_no'))return;
const el=$('pushb');if(!el)return;el.hidden=false;
el.innerHTML=`<span>${ic('bell',20)}</span><div class="b"><b>Active les notifications</b><small>Pour recevoir messages et appels même fermée</small></div><button class="btn" id="pyes" style="width:auto;padding:8px 12px">Activer</button><button id="pno" aria-label="Plus tard">${ic('close',18)}</button>`;
$('pyes').onclick=async()=>{el.hidden=true;toast(await pushOn()?'Notifications activées':'Notifications refusées')};
$('pno').onclick=()=>{el.hidden=true;localStorage.setItem('lt_push_no','1')}}
/* Ouverture depuis une notification */
function openUrl(u){try{const p=new URL(u,location.origin).searchParams,c=+p.get('chat'),g=+p.get('group'),msg=p.get('msg'),sn=p.get('n')||'';if(c){const x=list.find(u=>u.id===c);openChat(c,x?nm(x):(sn||'Discussion'),x&&x.avatar||'');if(msg)setTimeout(()=>{const t=$('ct');if(t){t.value=msg.slice(0,500);t.focus()}},350)}else if(g){const x=(window.groupsList||[]).find(u=>u.id===g);openChat(g,x?x.name:'Groupe',x&&x.avatar||'','group')}}catch(e){}}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='open')openUrl(e.data.url)});
return{installUI,install,addContact,people,sync,onSearch,newChat,invite,redeem,inviter,request,pushOn,pushOff,pushBanner,openUrl,get list(){return list},nm}
})();
window.CT=CT;

/* Oeil : voir / cacher le mot de passe */
(()=>{const b=document.getElementById('pwe'),i=document.getElementById('pw');if(!b||!i)return;
const on='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',off='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-7 0-11-7-11-7a19.8 19.8 0 0 1 5.06-5.94M9.9 4.24A10.9 10.9 0 0 1 12 4c7 0 11 7 11 7a19.9 19.9 0 0 1-3.17 4.19M14.12 14.12a3 3 0 1 1-4.24-4.24M1 1l22 22"/></svg>';
b.innerHTML=on;b.onclick=()=>{const show=i.type==='password';i.type=show?'text':'password';b.innerHTML=show?off:on;b.setAttribute('aria-label',show?'Cacher le mot de passe':'Afficher le mot de passe');i.focus()}})();
