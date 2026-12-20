/* Liste des discussions : filtres (Toutes, Non lues, Favoris, Groupes), épinglées, archivées, silencieuses.
   Les réglages sont gardés sur le serveur (ils suivent la personne d'un appareil à l'autre) et copiés ici pour s'afficher hors connexion. */
window.LPT=0; // moment du dernier appui long : sert à ignorer le clic qui suit
const CL=(()=>{
let prefs={},forUser=0,filter='all',arch=false,synced=0;
const key=(k,id)=>k+':'+id,pk=()=>'lamello_prefs_'+me.id;
const ensure=()=>{if(forUser===me.id)return;forUser=me.id;try{prefs=JSON.parse(localStorage.getItem(pk())||'{}')}catch(e){prefs={}}};
const save=()=>{try{localStorage.setItem(pk(),JSON.stringify(prefs))}catch(e){}};
const P=(k,id)=>{ensure();return prefs[key(k,id)]||{}};
async function sync(force){ensure();if(!force&&Date.now()-synced<30000)return;synced=Date.now();
try{const r=await fetch('/api/chats/prefs',{headers:hdr()});if(!r.ok)return;const d=(await r.json()).data||[],p={};
d.forEach(x=>p[key(x.kind,x.id)]={pinnedAt:x.pinnedAt,archived:x.archived,favorite:x.favorite,muted:x.muted});prefs=p;save();render()}catch(e){}}
async function setPref(kind,id,patch){ensure();const k=key(kind,id),old=prefs[k]?{...prefs[k]}:null,n={...(prefs[k]||{})};
if('pinned' in patch){if(patch.pinned&&Object.values(prefs).filter(x=>x.pinnedAt).length>=3&&!n.pinnedAt)return toast('Tu peux épingler 3 discussions au maximum');n.pinnedAt=patch.pinned?new Date().toISOString():null}
['archived','favorite','muted'].forEach(f=>{if(f in patch)n[f]=patch[f]});prefs[k]=n;save();render();
try{const r=await(await fetch('/api/chats/prefs',{method:'PUT',headers:hdr(),body:JSON.stringify({kind,id,...patch})})).json();if(!r.success)throw new Error(r.message||'Action impossible')}
catch(e){if(old)prefs[k]=old;else delete prefs[k];save();render();toast(e.message||'Connexion indisponible')}}
/* Fenêtre d'actions sur une discussion (liste, ou menu « Plus » dans la discussion) */
function menu(kind,id,name,after){const f=P(kind,id);
sheet(`<h2>${E(name)}</h2><div class="grp" style="margin-top:10px">
<button class="item" data-a="pin">${ic('pin',22)}<span>${f.pinnedAt?'Désépingler':'Épingler en haut'}</span></button>
<button class="item" data-a="arc">${ic('archive',22)}<span>${f.archived?'Désarchiver':'Archiver'}</span></button>
<button class="item" data-a="fav">${ic('star',22)}<span>${f.favorite?'Retirer des favoris':'Ajouter aux favoris'}</span></button>
<button class="item" data-a="mut">${ic(f.muted?'bell':'belloff',22)}<span>${f.muted?'Réactiver les notifications':'Mode silencieux'}</span></button></div>`);
document.querySelectorAll('#sh [data-a]').forEach(b=>b.onclick=()=>{closeSheet();const a=b.dataset.a;
setPref(kind,id,a==='pin'?{pinned:!f.pinnedAt}:a==='arc'?{archived:!f.archived}:a==='fav'?{favorite:!f.favorite}:{muted:!f.muted});if(after)after(a)})}
function build(){const out=[];
convs.forEach(c=>out.push({k:'dm',id:c.other_user,n:(c.first_name+' '+(c.last_name||'')).trim(),a:c.avatar,m:c.last_message==null?'Message supprimé':prev(c.last_message),t:c.last_time,u:c.unread||0}));
(groupsList||[]).forEach(g=>out.push({k:'group',id:g.id,n:g.name,a:g.avatar||'',m:prev(g.lastMessage),t:g.lastTime,u:g.unread||0}));
let lh=[];try{lh=JSON.parse(localStorage.getItem('lamello_lama_'+me.id)||'[]')}catch(e){}const ll=lh[lh.length-1];let t0=localStorage.getItem('lamello_lama_t_'+me.id);
if(!t0){t0=new Date().toISOString();try{localStorage.setItem('lamello_lama_t_'+me.id,t0)}catch(e){}}
out.push({k:'ai',id:0,n:'Lama',a:'',m:ll?ll.content:'Assistante IA de Lifetime',t:ll?ll.t:t0,u:0,empty:!ll});return out}
const av=x=>x.k==='ai'?`<span class="ava" style="width:52px;height:52px;background:var(--grad)">${ic('sparkle',26)}</span>`:x.k==='group'?(x.a?`<img class="ava" style="width:52px;height:52px" src="${E(th(x.a,160))}" alt="">`:`<span class="ava" style="width:52px;height:52px;background:hsl(${[270,255,285,240,300,262][x.id%6]} 60% 46%)">${ic('users',26)}</span>`):presence[x.id]?`<span class="pw">${ava(x.id,x.n,x.a,52)}<i class="od"></i></span>`:ava(x.id,x.n,x.a,52);
function row(x){const f=P(x.k,x.id),tag=x.k==='ai'?'data-lama="1"':x.k==='group'?`data-og="${x.id}"`:`data-oc="${x.id}"`;
return `<div class="row cr" role="button" tabindex="0" ${tag} data-n="${E(x.n)}" data-a="${E(x.a||'')}" data-pk="${x.k}:${x.id}">${av(x)}<div class="b"><b>${E(x.n)}</b><small>${E(x.m)}</small></div>
<div class="t"><span class="${x.u>0&&!f.muted?'tu':''}">${x.empty?'':when(x.t)}</span><div class="ti">${f.muted?ic('belloff',15):''}${f.pinnedAt?ic('pin',15):''}${x.u>0?`<span class="bd${f.muted?' mu':''}">${x.u}</span>`:''}</div></div>
<button class="rmb" aria-label="Options de la discussion">${ic('chevd',18)}</button></div>`}
function chips(all,unread){const n=(a,l)=>`<button class="fc${filter===a?' on':''}" data-fl="${a}">${l}</button>`;
$('cfl').innerHTML=arch?'':n('all','Toutes')+n('unread','Non lues'+(unread?' '+unread:''))+n('fav','Favoris')+n('group','Groupes')}
function render(){ensure();const q=$('q').value.trim().toLowerCase(),all=build(),f=x=>P(x.k,x.id);
const archived=all.filter(x=>f(x).archived),archU=archived.reduce((a,x)=>a+x.u,0);
const live=all.filter(x=>!f(x).archived),unread=live.filter(x=>x.u>0).length;
let r;if(q)r=all.filter(x=>x.n.toLowerCase().includes(q)||x.m.toLowerCase().includes(q));
else if(arch)r=archived;
else r=live.filter(x=>filter==='unread'?x.u>0:filter==='fav'?f(x).favorite:filter==='group'?x.k==='group':true);
r.sort((x,y)=>{const px=f(x).pinnedAt,py=f(y).pinnedAt;if(!!px!==!!py)return px?-1:1;if(px&&py&&px!==py)return new Date(py)-new Date(px);return new Date(y.t)-new Date(x.t)});
chips(all,unread);$('cfl').hidden=!!q;
let h='';if(arch&&!q)h+=`<div class="archh"><button data-arch="0" aria-label="Retour">${ic('back',22)}</button><b>Discussions archivées</b></div>`;
if(!q&&!arch&&filter==='all'&&archived.length)h+=`<button class="row archr" data-arch="1">${ic('archive',22)}<div class="b"><b>Archivées</b></div><span class="mut">${archived.length}${archU?` <span class="bd mu">${archU}</span>`:''}</span></button>`;
h+=r.map(row).join('');
if(!r.length){h+=q?'<p class="empty">Aucun résultat</p>':arch?'<p class="empty">Aucune discussion archivée</p>':filter==='unread'?'<p class="empty">Aucune discussion non lue</p>':filter==='fav'?'<p class="empty">Aucun favori pour le moment.<br>Appuie longuement sur une discussion pour l’ajouter.</p>':filter==='group'?'<p class="empty">Tu n’es dans aucun groupe pour le moment.</p>':''}
if(!q&&filter==='all'&&!arch&&!convs.length&&!(groupsList||[]).length)h+='<p class="empty">Aucune conversation pour le moment.<br>Cherche un contact ci-dessus, ou invite tes amis depuis le menu.</p>';
$('list').innerHTML=h;
const u=live.filter(x=>!f(x).muted).reduce((a,x)=>a+x.u,0);$('nb').hidden=!u;$('nb').textContent=u>99?'99+':u;
try{document.title=(u?'('+(u>99?'99+':u)+') ':'')+'Lifetime';if(navigator.setAppBadge){u?navigator.setAppBadge(u):navigator.clearAppBadge()}}catch(e){}}
/* Interactions */
const rowOf=e=>e.target.closest('.cr');
const open=r=>{const[k,id]=r.dataset.pk.split(':');menu(k,+id,r.dataset.n)};
document.addEventListener('click',e=>{if(Date.now()-LPT<800){e.stopPropagation();e.preventDefault()}},true);
let lt,lx,ly;
$('list').addEventListener('touchstart',e=>{const r=rowOf(e);if(!r)return;const t=e.touches[0];lx=t.clientX;ly=t.clientY;lt=setTimeout(()=>{LPT=Date.now();open(r)},500)},{passive:true});
$('list').addEventListener('touchmove',e=>{const t=e.touches[0];if(Math.abs(t.clientX-lx)>8||Math.abs(t.clientY-ly)>8)clearTimeout(lt)},{passive:true});
['touchend','touchcancel'].forEach(n=>$('list').addEventListener(n,()=>clearTimeout(lt),{passive:true}));
$('list').addEventListener('contextmenu',e=>{const r=rowOf(e);if(!r)return;e.preventDefault();open(r)});
$('list').addEventListener('click',e=>{const m=e.target.closest('.rmb');if(m){e.stopPropagation();e.preventDefault();open(m.closest('.cr'))}},true);
$('list').addEventListener('click',e=>{const a=e.target.closest('[data-arch]');if(a){arch=a.dataset.arch==='1';render();scrollTo(0,0)}});
$('list').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('cr'))e.target.click()});
$('cfl').addEventListener('click',e=>{const b=e.target.closest('[data-fl]');if(!b)return;filter=b.dataset.fl;render()});
return{sync,setPref,menu,render,P,get archived(){return arch},reset(){arch=false;filter='all'},showArchived(){arch=true;render()}}})();
function render(){CL.render()}
window.CL=CL;
