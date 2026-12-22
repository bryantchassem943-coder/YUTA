/* Vibes : fil plein écran de vidéos et de photos (Pour toi / Abonnements), j'aime (double appui), commentaires, enregistrés,
   partage, abonnements, pages des créateurs. Le fil « Pour toi » est classé par le serveur selon ce que la personne regarde et aime. */
const Vibes=(()=>{
const CLOUD=u=>isR2(u)||typeof u==='string'&&/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/(image|video)\/upload\/[A-Za-z0-9_\-.\/,%]+$/.test(u);
const EXT=/\.\w+$/,jpg=u=>u.replace(EXT,'.jpg');
const ECO=()=>localStorage.getItem('lt_dsave')!=='0';
const NET=()=>{const c=navigator.connection||{};return ECO()||c.saveData||/(^|-)2g|3g/.test(c.effectiveType||'')?'low':'ok'};
const VQ=()=>NET()==='low'?'f_auto,q_auto:low,w_360':'f_auto,q_auto:eco,w_540';   // moins de données : 540 px de large suffit sur téléphone
const poster=(p,w)=>isR2(p.url)?'':jpg(vurl(p.url,'so_0,q_auto:low,w_'+(w||360)));
const thumb=p=>isR2(p.url)?'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="#1b1230"/><path d="M125 105v110l90-55z" fill="#b79cff"/></svg>'):p.kind==='video'?jpg(vurl(p.url,'so_0,w_320,h_320,c_fill,q_auto')):p.url.replace('/upload/','/upload/w_320,h_320,c_fill,q_auto,f_auto/');
const nameOf=p=>((p.firstName||'')+' '+(p.lastName||'')).trim()||'Utilisateur';
let blocked=false,unlockT=0,sound=localStorage.getItem('lamello_vsound')!=='0',main=null,mode='foryou',kind='',tag='',built=false;
const dec=t=>String(t||'').replace(/&#0?39;|&apos;|&#x27;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const cap=p=>E(dec(p.caption||'')).replace(/#([\p{L}\p{N}_]{2,30})/gu,(m,t)=>`<span class="vtg" data-tag="${t}">${m}</span>`).replace(/\n/g,'<br>');
const sndIcon=()=>ic(sound?'volume':'volumeoff',24);
const link=p=>location.origin+'/?vibe='+p.id;

/* ================= Le fil (utilisé par l'onglet, la page d'un créateur, les enregistrés et un lien partagé) ================= */
function feed(host,cfg){
host.innerHTML='<div class="vfeed"></div>';const root=host.querySelector('.vfeed');
const S={items:[],act:-1,busy:false,end:!!cfg.noMore,seen:new Set(),paused:false,t0:0};
(cfg.items||[]).forEach(p=>S.seen.add(p.id));
const el=i=>root.querySelector(`.vi[data-i="${i}"]`);
const actHtml=p=>`<button class="va${p.liked?' on':''}" data-a="like" aria-label="J’aime">${ic('heart',34,p.liked)}<span>${fmtN(p.likes)}</span></button>
<button class="va" data-a="cm" aria-label="Commentaires">${ic('comment',32)}<span>${fmtN(p.comments)}</span></button>
<button class="va${p.saved?' sv':''}" data-a="save" aria-label="Enregistrer">${ic('bookmark',32,p.saved)}<span>${fmtN(p.favs)}</span></button>
<button class="va" data-a="share" aria-label="Partager">${ic('share',32)}<span>${fmtN(p.shares)}</span></button>
<button class="va" data-a="more" aria-label="Plus d’options">${ic('more',28)}</button>`;
const botHtml=p=>`<div class="vwho"><button data-a="creator" class="vav" aria-label="Voir le profil">${ava(p.userId,nameOf(p),p.avatar,42,true)}</button><button data-a="creator" class="vnm">${E(nameOf(p))}</button>${p.mine?'':`<button class="vfl${p.following?' on':''}" data-a="follow">${p.following?'Abonné':'Suivre'}</button>`}</div>${p.caption?`<div class="vcap" data-a="cap">${cap(p)}</div>`:''}`;
const itemHtml=(p,i)=>`<article class="vi" data-i="${i}"><div class="vm">${p.kind==='video'?`<video class="vv" playsinline loop preload="none" poster="${E(poster(p))}" data-src="${E(vurl(p.url,VQ()))}"></video>`:`<div class="vbg" data-bg="${E(p.url.replace('/upload/','/upload/w_200,q_auto,f_auto/'))}"></div><img class="vimg" alt="" data-src="${E(p.url.replace('/upload/','/upload/w_900,q_auto:eco,f_auto/'))}">`}</div><div class="vsh"></div><div class="vact">${actHtml(p)}</div><div class="vbot">${botHtml(p)}</div>${p.kind==='video'?'<div class="vpg"><i></i></div>':''}<div class="vpl">${ic('play',54,true)}</div></article>`;
function append(list){const at=S.items.length;list=list.filter(p=>CLOUD(p.url));S.items.push(...list);root.querySelector('.vemp')&&root.querySelector('.vemp').remove();
root.insertAdjacentHTML('beforeend',list.map((p,k)=>itemHtml(p,at+k)).join(''));list.forEach((p,k)=>S.io.observe(el(at+k)));return list.length}
function refresh(p){S.items.forEach((q,i)=>{if(q.id===p.id){const e=el(i);if(e){e.querySelector('.vact').innerHTML=actHtml(q);e.querySelector('.vbot').innerHTML=botHtml(q)}}else if(q.userId===p.userId&&q!==p){q.following=p.following;const e=el(i);if(e)e.querySelector('.vbot').innerHTML=botHtml(q)}})}
/* chargement des publications */
const cacheKey=()=>'u'+me.id+'/vibes2/'+cfg.mode+'-'+(cfg.kind||'')+'-'+(cfg.tag||'');
async function more(){if(S.busy||S.end)return;S.busy=true;
try{const q=new URLSearchParams({mode:cfg.mode,limit:10});if(cfg.kind)q.set('kind',cfg.kind);if(cfg.tag)q.set('tag',cfg.tag);if(cfg.user)q.set('user',cfg.user);
if(cfg.mode==='foryou'){const ex=[...S.seen].slice(-250);if(ex.length)q.set('exclude',ex.join(','))}else q.set('offset',S.items.length);
const r=await fetch('/api/videos/feed?'+q,{headers:hdr()});if(r.status===401)return logout();const d=await r.json();if(!d.success)throw new Error(d.message||'Chargement impossible');
const fresh=d.data.filter(p=>!S.seen.has(p.id));fresh.forEach(p=>S.seen.add(p.id));const n=append(fresh);
if(cfg.mode==='foryou'?!fresh.length:d.data.length<10)S.end=true;if(!S.items.length&&cfg.cache!==false&&n)KV.set(cacheKey(),fresh.slice(0,10))}
catch(e){if(!S.items.length){const c=cfg.cache!==false?await KV.get(cacheKey()):null;if(c&&c.length){append(c);S.end=true;toast('Hors ligne : les publications enregistrées sont affichées')}else root.innerHTML=`<div class="vemp"><p>Impossible de charger les publications.</p><button class="btn" data-a="retry" style="width:auto;padding:10px 22px">Réessayer</button></div>`}}
S.busy=false;if(S.end&&!S.items.length&&!root.querySelector('.vemp'))root.innerHTML=cfg.empty?cfg.empty():'<div class="vemp"><p>Aucune publication pour le moment.</p></div>'}
/* lecture, son, signaux */
function srcs(i){S.items.forEach((p,k)=>{const e=el(k);if(!e)return;const d=Math.abs(k-i),v=e.querySelector('video'),im=e.querySelector('img.vimg'),bg=e.querySelector('.vbg');
const near=d===0||(k>i&&d===1&&NET()==='ok');
if(near){if(v&&!v.src)v.src=v.dataset.src;if(im&&!im.src)im.src=im.dataset.src;if(bg&&!bg.style.backgroundImage)bg.style.backgroundImage=`url("${bg.dataset.bg}")`}
else if(d>=2){if(v&&v.src){v.removeAttribute('src');v.load()}if(im&&im.src&&d>=5)im.removeAttribute('src')}})}
function play(e){const v=e.querySelector('video');if(!v)return;if(!v.src)v.src=v.dataset.src;v.muted=!sound;e.classList.remove('paused');
const pr=v.play();if(pr&&pr.catch)pr.catch(()=>{if(!v.muted){v.muted=true;sound=false;blocked=true;sync();hintSound()}v.play().catch(()=>{})})}
/* Le navigateur peut refuser le son avant le premier geste : on démarre muet, puis le premier toucher active le son */
function wantSound(){try{return localStorage.getItem('lamello_vsound')!=='0'}catch(e){return true}}
function unlockSound(){if(!blocked)return false;blocked=false;if(!wantSound())return false;sound=true;sync();unlockT=Date.now();document.querySelectorAll('.vhint.snd').forEach(x=>x.remove());const it=el(S.act),v=it&&it.querySelector('video');if(v){v.muted=false;v.play().catch(()=>{})}return true}
function hintSound(){const h=$('v-vibes');if(!h||h.querySelector('.vhint.snd'))return;h.insertAdjacentHTML('beforeend','<div class="vhint snd"><div class="vfing up">👆</div><span>Touche l’écran pour activer le son</span></div>');setTimeout(()=>document.querySelectorAll('.vhint.snd').forEach(x=>x.remove()),9000)}
/* Petit guide animé la première fois : glisser, double appui, son */
function tour(){let done='1';try{done=localStorage.getItem('lt_vibes_tour')}catch(e){}if(done)return;try{localStorage.setItem('lt_vibes_tour','1')}catch(e){}
const h=$('v-vibes');if(!h)return;const steps=[
['<div class="vhint tr"><div class="vfing swipe">👆</div><span>Glisse vers le haut pour voir la vidéo suivante</span></div>',3600],
['<div class="vhint tr"><div class="vfing dbl">👆</div><span>Appuie 2 fois pour aimer. Appuie 1 fois pour mettre en pause</span></div>',3600],
['<div class="vhint tr top"><i class="vring r2"></i><span>Ici : couper ou remettre le son</span></div>',3200]];
let k=0;const stop=()=>{k=99;h.querySelectorAll('.vhint.tr').forEach(x=>x.remove())};
const next=()=>{h.querySelectorAll('.vhint.tr').forEach(x=>x.remove());if(k>=steps.length)return;h.insertAdjacentHTML('beforeend',steps[k][0]);const d=steps[k][1];k++;setTimeout(next,d)};
setTimeout(next,900);h.addEventListener('touchmove',stop,{once:true,passive:true})}
function sync(){document.querySelectorAll('.vv').forEach(v=>v.muted=!sound);document.querySelectorAll('[data-v="snd"]').forEach(b=>b.innerHTML=sndIcon())}
function leave(i){if(i<0)return;clearTimeout(S.seenT);const p=S.items[i],e=el(i);if(!p||!e)return;const v=e.querySelector('video'),sec=(Date.now()-S.t0)/1000;let w;
if(v){v.pause();const d=v.duration||0;w=p._loops?1:d?Math.min(1,(p._max||0)/d):0}else w=Math.min(1,sec/4);
if(sec>.4)fetch('/api/videos/'+p.id+'/signal',{method:'POST',headers:hdr(),body:JSON.stringify({watched:w,skipped:sec<1.5&&w<.25})}).catch(()=>{})}
function activate(i){if(S.paused||i===S.act||!S.items[i])return;leave(S.act);S.act=i;S.t0=Date.now();srcs(i);const e=el(i),p=S.items[i];play(e);
S.seenT=setTimeout(()=>{if(S.act===i&&!p._sn){p._sn=1;fetch('/api/videos/'+p.id+'/signal',{method:'POST',headers:hdr(),body:JSON.stringify({watched:.05,skipped:false})}).catch(()=>{})}},1200);
if(!p._v){p._v=1;fetch('/api/videos/'+p.id+'/view',{method:'POST',headers:hdr()}).catch(()=>{})}
if(i>=S.items.length-3)more();if(i===0&&!cfg.noMore)tour();cfg.onActive&&cfg.onActive(p)}
S.io=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting&&x.intersectionRatio>=.6)activate(+x.target.dataset.i)}),{root,threshold:[.6,.9]});
root.addEventListener('timeupdate',e=>{const v=e.target,it=v.closest('.vi');if(!it)return;const p=S.items[+it.dataset.i];if(!p)return;if(v.currentTime+.6<(p._last||0))p._loops=(p._loops||0)+1;p._last=v.currentTime;p._max=Math.max(p._max||0,v.currentTime);
const b=it.querySelector('.vpg i');if(b&&v.duration)b.style.width=(v.currentTime/v.duration*100)+'%'},true);
root.addEventListener('loadedmetadata',e=>{const v=e.target;if(v.videoWidth>v.videoHeight*1.05){const it=v.closest('.vi');it&&it.classList.add('land')}},true);
root.addEventListener('error',e=>{if(e.target.tagName==='VIDEO'&&e.target.getAttribute('src')){const it=e.target.closest('.vi');it&&it.classList.add('verr')}},true);
root.addEventListener('pointerdown',()=>{unlockSound()},{capture:true,passive:true});
/* gestes : un appui = lecture / pause, deux appuis = j'aime */
let lastT=0,lastIt=null,tapT;
function burst(it,x,y){const r=it.getBoundingClientRect(),s=document.createElement('span');s.className='vbt';s.innerHTML=ic('heart',92,true);s.style.left=(x-r.left)+'px';s.style.top=(y-r.top)+'px';it.appendChild(s);setTimeout(()=>s.remove(),900)}
async function like(p,keep){const was=p.liked,n=p.likes;if(keep&&was)return;p.liked=!was;p.likes=Math.max(0,n+(was?-1:1));refresh(p);
try{const d=await(await fetch('/api/videos/'+p.id+'/like',{method:'POST',headers:hdr(),body:JSON.stringify(keep?{keep:true}:{})})).json();if(!d.success)throw 0;p.liked=d.data.liked;p.likes=d.data.likes;refresh(p)}catch(e){p.liked=was;p.likes=n;refresh(p);toast('Connexion indisponible')}}
function tap(ev,it){if(Date.now()-unlockT<500)return;const now=Date.now();if(lastIt===it&&now-lastT<300){clearTimeout(tapT);lastT=0;const p=S.items[+it.dataset.i];burst(it,ev.clientX,ev.clientY);like(p,true);return}
lastT=now;lastIt=it;clearTimeout(tapT);tapT=setTimeout(()=>{const v=it.querySelector('video');if(!v)return;if(v.paused){v.play().catch(()=>{});it.classList.remove('paused')}else{v.pause();it.classList.add('paused')}},300)}
/* actions */
async function post(u,m,b){const r=await(await fetch(u,{method:m||'POST',headers:hdr(),body:b?JSON.stringify(b):undefined})).json();if(!r.success)throw new Error(r.message||'Action impossible');return r.data}
async function act(a,p,it){try{
if(a==='like')return like(p,false);
if(a==='cm')return comments(p,()=>refresh(p));
if(a==='save'){const d=await post('/api/videos/'+p.id+'/fav');p.saved=d.saved;p.favs=d.favs;refresh(p);toast(d.saved?'Ajouté à tes enregistrés':'Retiré de tes enregistrés');return}
if(a==='share')return shareSheet({title:'Partager',text:p.caption?p.caption.slice(0,100):'Regarde cette publication sur Lifetime',url:link(p),done:()=>{post('/api/videos/'+p.id+'/share').then(d=>{p.shares=d.shares;refresh(p)}).catch(()=>{})}});
if(a==='more')return moreMenu(p,it);
if(a==='follow'){const was=p.following,d=await post('/api/users/'+p.userId+'/follow',was?'DELETE':'POST');p.following=d.following;refresh(p);return}
if(a==='creator'){if(cfg.user===p.userId&&cfg.close)return cfg.close();return openCreator(p.userId)}
if(a==='cap')return it.querySelector('.vcap').classList.toggle('open');
if(a==='retry'){root.innerHTML='';S.end=false;return more()}
if(a==='noop')return}catch(e){toast(e.message||'Connexion indisponible')}}
function moreMenu(p,it){sheet(`<h2>Options</h2><div class="grp" style="margin-top:10px"><a class="item" href="${E(vurl(p.url,'fl_attachment'))}" download>${ic('download',22)}<span>Télécharger</span></a><button class="item" id="vcp">${ic('link',22)}<span>Copier le lien</span></button>${p.mine?`<button class="item red" id="vdl">${ic('trash',22)}<span>Supprimer</span></button>`:`<button class="item red" id="vrp">${ic('flag',22)}<span>Signaler</span></button>`}</div>`);
$('vcp').onclick=()=>{closeSheet();navigator.clipboard?navigator.clipboard.writeText(link(p)).then(()=>toast('Lien copié')):toast('Copie indisponible ici')};
if($('vrp'))$('vrp').onclick=()=>{closeSheet();report('video',p.id)};
if($('vdl'))$('vdl').onclick=async()=>{if(!confirm('Supprimer cette publication ?'))return;closeSheet();try{await post('/api/videos/'+p.id,'DELETE');S.act=-1;it.remove();toast('Publication supprimée');if(!root.querySelector('.vi'))root.innerHTML='<div class="vemp"><p>Aucune publication pour le moment.</p></div>'}catch(e){toast(e.message)}}}
root.addEventListener('click',e=>{const tg=e.target.closest('[data-tag]');if(tg){e.stopPropagation();return cfg.onTag&&cfg.onTag('#'+tg.dataset.tag)}
const it=e.target.closest('.vi'),a=e.target.closest('[data-a]');
if(a){const p=it&&S.items[+it.dataset.i];if(a.dataset.a==='retry')return act('retry');if(p)act(a.dataset.a,p,it);return}
if(it&&e.target.closest('.vm,.vpl'))tap(e,it)});
const api={S,root,more,sync,
pause(){S.paused=true;leave(S.act);S.act=-1;root.querySelectorAll('video').forEach(v=>v.pause())},
resume(){S.paused=false;const i=Math.round(root.scrollTop/(root.clientHeight||1));S.act=-1;activate(i)},
next(d){const it=el(S.act),t=it&&(d>0?it.nextElementSibling:it.previousElementSibling);if(t&&t.classList.contains('vi'))t.scrollIntoView({behavior:'smooth',block:'start'})},
toggle(){const it=el(S.act),v=it&&it.querySelector('video');if(v){if(v.paused){v.play().catch(()=>{});it.classList.remove('paused')}else{v.pause();it.classList.add('paused')}}},
like(){const p=S.items[S.act];p&&like(p,false)},
destroy(){leave(S.act);S.io.disconnect();root.querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load()})}};
/* démarrage */
if(cfg.items&&cfg.items.length){append(cfg.items);const s=cfg.start||0;if(s>0){const t=el(s);if(t)root.scrollTop=t.offsetTop}setTimeout(()=>activate(s),30);if(cfg.mode==='single')S.end=true}else more();
return api}

/* ================= Commentaires ================= */
async function comments(p,changed){let off=0,total=p.comments;const draw=()=>{$('cth').textContent=total?fmtN(total)+(total>1?' commentaires':' commentaire'):'Commentaires'};
sheet(`<h2 id="cth">Commentaires</h2><div class="cml" id="cml"><p class="empty">Chargement…</p></div><div class="cmi"><input id="cmin" maxlength="500" placeholder="Ajouter un commentaire…" autocomplete="off"><button id="cmsd" aria-label="Envoyer">${ic('send',22)}</button></div>`);draw();
const row=c=>`<div class="cmt" data-c="${c.id}">${ava(c.userId,((c.firstName||'')+' '+(c.lastName||'')).trim(),c.avatar,34,true)}<div class="b"><b>${E(((c.firstName||'')+' '+(c.lastName||'')).trim())}</b> <small>${when(c.createdAt)}</small><p>${E(c.content).replace(/\n/g,'<br>')}</p></div>${c.canDelete?`<button data-del="${c.id}" aria-label="Supprimer le commentaire">${ic('trash',18)}</button>`:`<button data-rep="${c.id}" aria-label="Signaler le commentaire">${ic('flag',18)}</button>`}</div>`;
const load=async()=>{try{const d=await(await fetch('/api/videos/'+p.id+'/comments?offset='+off,{headers:hdr()})).json();if(!d.success)throw new Error(d.message);
const box=$('cml');if(!box)return;if(!off)box.innerHTML='';const old=box.querySelector('.cmm');old&&old.remove();box.insertAdjacentHTML('beforeend',d.data.map(row).join(''));off+=d.data.length;
if(d.data.length>=50)box.insertAdjacentHTML('beforeend','<button class="lnk cmm" style="display:block;margin:10px auto">Voir plus</button>');
if(!off)box.innerHTML='<p class="empty">Aucun commentaire pour le moment.<br>Sois le premier à écrire.</p>'}catch(e){$('cml')&&($('cml').innerHTML='<p class="empty">Impossible de charger les commentaires.</p>')}};
load();
$('cml').onclick=async e=>{if(e.target.closest('.cmm'))return load();const d=e.target.closest('[data-del]'),r=e.target.closest('[data-rep]');
if(r)return report('comment',+r.dataset.rep);if(!d)return;
try{const x=await(await fetch('/api/videos/'+p.id+'/comments/'+d.dataset.del,{method:'DELETE',headers:hdr()})).json();if(!x.success)throw new Error(x.message||'Suppression impossible');
d.closest('.cmt').remove();total=x.data.total;p.comments=total;draw();changed&&changed();if(!$('cml').querySelector('.cmt'))$('cml').innerHTML='<p class="empty">Aucun commentaire pour le moment.</p>'}catch(x){toast(x.message)}};
const send=async()=>{const t=$('cmin').value.trim();if(!t)return;$('cmsd').disabled=true;
try{const x=await(await fetch('/api/videos/'+p.id+'/comments',{method:'POST',headers:hdr(),body:JSON.stringify({content:t})})).json();if(!x.success)throw new Error(x.message||'Envoi impossible');
$('cmin').value='';const box=$('cml'),em=box.querySelector('.empty');em&&em.remove();box.insertAdjacentHTML('afterbegin',row(x.data));box.scrollTop=0;off++;total=x.data.total;p.comments=total;draw();changed&&changed()}catch(e){toast(e.message)}
$('cmsd')&&($('cmsd').disabled=false)};
$('cmsd').onclick=send;$('cmin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();send()}}}

/* ================= Publier ================= */
/* Longues vidéos : envoi direct vers R2 (lien signé fourni par le serveur) */
async function r2Up(f,onp){const r=await(await fetch('/api/videos/r2-upload?size='+f.size,{headers:hdr()})).json();if(!r.success)throw new Error(r.message||'Envoi impossible');
await new Promise((ok,ko)=>{const x=new XMLHttpRequest();x.open('PUT',r.data.uploadUrl);x.setRequestHeader('Content-Type','video/mp4');x.upload.onprogress=e=>{if(onp&&e.lengthComputable)onp(Math.round(e.loaded/e.total*100))};x.onload=()=>x.status<300?ok():ko(new Error('Envoi refusé ('+x.status+')'));x.onerror=()=>ko(new Error('Connexion interrompue : réessaie avec une meilleure connexion'));x.send(f)});
return r.data.publicUrl}
function pick(k){const f=document.createElement('input');f.type='file';f.accept=k==='image'?'image/*':'video/*';f.onchange=()=>{const x=f.files[0];if(x)preview(x,k)};f.click()}
async function preview(f,k){try{let blob=f,url;
if(k==='image'){if(!f.type.startsWith('image/'))return toast('Choisis une photo');blob=await shrinkTo(f,1600,.82,true);url=URL.createObjectURL(blob)}
else{if(!f.type.startsWith('video/'))return toast('Choisis un fichier vidéo');if(f.size>1536*1048576)return toast('Vidéo trop lourde (1,5 Go maximum)');if(await vdur(f)>2700)return toast('Vidéo trop longue (45 minutes maximum)');url=URL.createObjectURL(f)}
sheet(`<h2>Aperçu avant publication</h2>${k==='image'?`<img src="${url}" alt="" style="width:100%;max-height:40vh;object-fit:contain;border-radius:12px;background:#000;margin-top:10px">`:`<video src="${url}" controls playsinline style="width:100%;max-height:40vh;border-radius:12px;background:#000;margin-top:10px"></video>`}<input id="vcap" maxlength="300" placeholder="Légende et #hashtags (facultatif)" style="margin-top:10px"><button class="btn ghost" id="vai" type="button" style="margin-top:8px">✨ Me proposer une légende</button><div id="vsg"></div>${k==='video'&&f.size>95*1048576?`<p class="mut" style="margin-top:8px">Vidéo lourde (${Math.round(f.size/1048576)} Mo) : elle sera envoyée en haute capacité. Pour économiser ta connexion et celle des autres, tu peux la compresser avant avec le script <b>compresser-video.ps1</b> (dossier outils).</p>`:''}<button class="btn" id="vpub">Publier pour tout le monde</button><p class="mut" id="vst" style="margin-top:8px">Cette publication sera visible par tous les utilisateurs.</p>`);
$('vai').onclick=async()=>{const a=$('vai');a.disabled=true;a.textContent='Lama réfléchit…';try{const r=await(await fetch('/api/assistant/caption',{method:'POST',headers:hdr(),body:JSON.stringify({hint:$('vcap').value,kind:k})})).json();if(!r.success)throw new Error(r.message||'Indisponible');$('vsg').innerHTML=r.data.map(t=>`<button type="button" class="sgc">${E(t)}</button>`).join('');$('vsg').onclick=e=>{const c=e.target.closest('.sgc');if(c){$('vcap').value=c.textContent;$('vsg').innerHTML=''}}}catch(x){toast(x.message)}a.disabled=false;a.textContent='✨ Me proposer une légende'};
$('vpub').onclick=async()=>{const b=$('vpub'),st=$('vst');b.disabled=true;try{const u=(k==='video'&&blob.size>95*1048576)?await r2Up(blob,n=>st.textContent='Envoi '+n+' %'):await cloudUp(blob,k==='image'?'image':'video',n=>st.textContent='Envoi '+n+' %',k==='image'?'post':undefined);
const r=await(await fetch('/api/videos',{method:'POST',headers:hdr(),body:JSON.stringify({url:u,kind:k,caption:$('vcap').value})})).json();if(!r.success)throw new Error(r.message||'Publication impossible');
closeSheet();toast('Publié');if(main&&!$('v-vibes').hidden)remount()}catch(e){toast(e.message||'Envoi impossible');b.disabled=false}}}catch(e){toast(e.message||'Fichier illisible')}}

/* ================= Pages (créateur, enregistrés) et lecteur plein écran ================= */
let pageEl=null,viewEl=null,view=null,pageFeed=null;
function closeView(){if(view){view.destroy();view=null}if(viewEl){viewEl.remove();viewEl=null}if(main&&!$('v-vibes').hidden&&!pageEl)main.resume()}
function openViewer(items,start,c){closeView();if(main)main.pause();viewEl=document.createElement('div');viewEl.className='vvw';
viewEl.innerHTML='<div class="vsl"></div><button class="vx" aria-label="Fermer">'+ic('back',26)+'</button><div class="vnv"><button data-n="-1" aria-label="Précédent">'+ic('chevu',26)+'</button><button data-n="1" aria-label="Suivant">'+ic('chevd',26)+'</button></div><button class="vsd" data-v="snd" aria-label="Son">'+sndIcon()+'</button>';
document.body.appendChild(viewEl);viewEl.querySelector('.vx').onclick=closeView;
view=feed(viewEl.querySelector('.vsl'),{...c,items,start,cache:false,close:closeView,onTag:t=>{closeView();closePage();setTag(t)}});
viewEl.querySelector('[data-v="snd"]').onclick=()=>{toggleSound();view&&view.sync()};
viewEl.querySelector('.vnv').addEventListener('click',e=>{const n=e.target.closest('[data-n]');n&&view.next(+n.dataset.n)})}
function closePage(){closeView();if(pageEl){pageEl.remove();pageEl=null}pageFeed=null;if(main&&!$('v-vibes').hidden)main.resume()}
async function openPage(title,c){closePage();if(main)main.pause();pageEl=document.createElement('div');pageEl.className='vpgw';
pageEl.innerHTML=`<div class="vpgh"><button class="vx2" aria-label="Retour">${ic('back',24)}</button><b>${E(title)}</b></div><div class="vpgb"></div>`;document.body.appendChild(pageEl);
pageEl.querySelector('.vx2').onclick=closePage;const body=pageEl.querySelector('.vpgb');
const grid={items:[],end:false,busy:false};
let head='';if(c.user){try{const p=(await(await fetch('/api/users/'+c.user+'/profile',{headers:hdr()})).json()).data,n=nameOf(p);if(!pageEl)return;
pageEl.querySelector('.vpgh b').textContent=n;
head=`<div class="vprof">${ava(p.id,n,p.avatar,92,true)}<h2>${E(n)}${p.isVerified?' <span class="mut" style="font-size:13px;font-weight:600">(vérifié)</span>':''}</h2><p class="vst"><span><b>${fmtN(p.posts)}</b>publications</span><span><b id="vfo">${fmtN(p.followers)}</b>abonnés</span><span><b>${fmtN(p.following)}</b>abonnements</span></p>
<div class="vbtn">${p.isMe?'':`<button class="btn${p.isFollowing?' alt':''}" id="vfb">${p.isFollowing?'Abonné':'Suivre'}</button><button class="btn alt" id="vwr"${p.requestPending&&!p.canWrite?' disabled':''}>${p.canWrite?'Écrire':p.requestPending?'Invitation envoyée':'Inviter'}</button>`}${p.shopSlug?`<a class="btn alt" href="/boutique.html?slug=${encodeURIComponent(p.shopSlug)}">Boutique</a>`:''}</div></div>`;
c.profile=p}catch(e){head='<p class="empty">Profil indisponible</p>'}}
body.innerHTML=head+'<div class="gtg" id="gtg"></div><div id="gmo" style="text-align:center;padding:14px"></div>';
if(c.user&&$('vfb')){const p=c.profile;$('vfb').onclick=async()=>{try{const on=!p.isFollowing,d=await post('/api/users/'+p.id+'/follow',on?'POST':'DELETE');p.isFollowing=d.following;$('vfb').textContent=d.following?'Abonné':'Suivre';$('vfb').classList.toggle('alt',d.following);$('vfo').textContent=fmtN(d.followers)}catch(e){toast(e.message)}};
$('vwr').onclick=async()=>{if(p.canWrite||p.canWrite===undefined){closePage();return openChat(p.id,nameOf(p),p.avatar||'','dm')}const st=await CT.request(p.id);if(st==='contact'){p.canWrite=true;closePage();openChat(p.id,nameOf(p),p.avatar||'','dm')}else if(st==='pending'){p.requestPending=true;$('vwr').textContent='Invitation envoyée';$('vwr').disabled=true}}}
const more=async()=>{if(grid.busy||grid.end)return;grid.busy=true;try{const q=new URLSearchParams({mode:c.mode,limit:20,offset:grid.items.length});if(c.user)q.set('user',c.user);
const d=(await(await fetch('/api/videos/feed?'+q,{headers:hdr()})).json()).data||[];const ok=d.filter(p=>CLOUD(p.url));const at=grid.items.length;grid.items.push(...ok);if(d.length<20)grid.end=true;
if(!pageEl)return;$('gtg').insertAdjacentHTML('beforeend',ok.map((p,k)=>`<button class="gtl" data-i="${at+k}"><img loading="lazy" src="${E(thumb(p))}" alt="">${p.kind==='video'?`<span class="gtm">${ic('play',14,true)} ${fmtN(p.views)}</span>`:''}</button>`).join(''));
$('gmo').innerHTML=grid.end?(grid.items.length?'':'<p class="empty">Aucune publication pour le moment.</p>'):'<button class="lnk" id="gmb">Voir plus</button>';if($('gmb'))$('gmb').onclick=more}catch(e){$('gmo')&&($('gmo').innerHTML='<p class="empty">Impossible de charger les publications.</p>')}grid.busy=false};
$('gtg').onclick=e=>{const t=e.target.closest('[data-i]');if(!t)return;openViewer(grid.items.slice(),+t.dataset.i,{mode:c.mode,user:c.user})};
pageFeed=grid;more()}
const openCreator=id=>openPage('Profil',{mode:'user',user:id});
const openSaved=()=>openPage('Enregistrés',{mode:'saved'});
async function openPost(id){try{const d=await(await fetch('/api/videos/'+id,{headers:hdr()})).json();if(!d.success)throw new Error(d.message||'Publication introuvable ou supprimée');openViewer([d.data],0,{mode:'single'})}catch(e){toast(e.message)}}

/* ================= Onglet Vibes ================= */
function toggleSound(){sound=!sound;try{localStorage.setItem('lamello_vsound',sound?'1':'0')}catch(e){}document.querySelectorAll('[data-v="snd"]').forEach(b=>b.innerHTML=sndIcon());document.querySelectorAll('.vv').forEach(v=>v.muted=!sound)}
function build(){const sec=$('v-vibes');sec.innerHTML=`<div class="vsl" id="vsl"></div><div class="vtop"><div class="vtabs"><button data-m="following">Abonnements</button><button data-m="foryou">Pour toi</button></div><div class="vtr"><button data-v="search" aria-label="Rechercher">${ic('search',24)}</button><button data-v="snd" aria-label="Son"></button><button data-v="menu" aria-label="Publier et plus">${ic('more',24)}</button></div>
<div class="vkind"><button data-k="">Tout</button><button data-k="video">Vidéos</button><button data-k="image">Photos</button><button class="vtagc" id="vtgc" hidden></button></div></div><div class="vnv"><button data-n="-1" aria-label="Précédent">${ic('chevu',26)}</button><button data-n="1" aria-label="Suivant">${ic('chevd',26)}</button></div>`;
sec.querySelector('.vnv').addEventListener('click',e=>{const n=e.target.closest('[data-n]');n&&main&&main.next(+n.dataset.n)});
sec.querySelector('.vtop').addEventListener('click',e=>{const m=e.target.closest('[data-m]'),k=e.target.closest('[data-k]'),v=e.target.closest('[data-v]');
if(m){if(mode===m.dataset.m)return remount();mode=m.dataset.m;return remount()}
if(k){if(kind===k.dataset.k)return;kind=k.dataset.k;return remount()}
if(e.target.closest('#vtgc')){tag='';return remount()}
if(v&&v.dataset.v==='search')return openSearch();
if(v&&v.dataset.v==='snd'){toggleSound();return}
if(v&&v.dataset.v==='menu')menu()});built=true}
function openSearch(){let tab='video',items=[],tm=0;
sheet(`<h2>Rechercher</h2><input id="vq" placeholder="Mot, légende, #hashtag ou créateur" autocomplete="off" style="margin:10px 0 8px"><div class="vkind" id="vsk" style="position:static;padding:0 0 8px"><button data-t="video" class="on">Vidéos</button><button data-t="image">Photos</button><button data-t="people">Personnes</button></div><div id="vsr"><p class="mut" style="padding:8px 2px">Tape au moins 2 lettres. Astuce : écris #mot pour voir un hashtag.</p></div>`);
const go=async()=>{const q=$('vq').value.trim(),r=$('vsr');if(q.length<2){r.className='';r.innerHTML='<p class="mut" style="padding:8px 2px">Tape au moins 2 lettres. Astuce : écris #mot pour voir un hashtag.</p>';return}
if(q[0]==='#'&&q.length>2){closeSheet();return setTag(q)}
r.className='';r.innerHTML='<p class="mut" style="padding:8px 2px">Recherche…</p>';
try{if(tab==='people'){const d=(await(await fetch('/api/contacts/people?q='+encodeURIComponent(q),{headers:hdr()})).json()).data||[];r.innerHTML=d.length?d.map(u=>`<button class="row" data-u="${u.id}" style="width:100%;text-align:left">${ava(u.id,nameOf(u),u.avatar,44,true)}<div class="b"><b>${E(nameOf(u))}</b><small>${u.seller?'Vendeur':'Sur Lifetime'}</small></div></button>`).join(''):'<p class="mut" style="padding:8px 2px">Aucune personne trouvée.</p>';return}
const d=(await(await fetch('/api/videos/search?q='+encodeURIComponent(q)+'&kind='+tab,{headers:hdr()})).json()).data||[];items=d.filter(p=>CLOUD(p.url));
r.className='gtg';r.style.cssText='max-height:52vh;overflow:auto';r.innerHTML=items.length?items.map((p,k)=>`<button class="gtl" data-i="${k}"><img loading="lazy" src="${E(thumb(p))}" alt="">${p.kind==='video'?`<span class="gtm">${ic('play',14,true)} ${fmtN(p.views)}</span>`:''}</button>`).join(''):'<p class="mut" style="padding:8px 2px;grid-column:1/-1">Rien trouvé.</p>'}catch(e){r.innerHTML='<p class="mut" style="padding:8px 2px">Connexion indisponible.</p>'}};
$('vq').oninput=()=>{clearTimeout(tm);tm=setTimeout(go,350)};$('vq').focus();
$('vsk').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;tab=b.dataset.t;$('vsk').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));go()};
$('vsr').onclick=e=>{const g=e.target.closest('[data-i]'),u=e.target.closest('[data-u]');if(g){const k=+g.dataset.i;closeSheet();openViewer(items.slice(),k,{mode:'single'})}else if(u){closeSheet();openCreator(+u.dataset.u)}}}
function menu(){sheet(`<h2>Vibes</h2><div class="grp" style="margin-top:10px"><button class="item" id="mvv">${ic('video',22)}<span>Publier une vidéo</span></button><button class="item" id="mvi">${ic('image',22)}<span>Publier une photo</span></button><button class="item" id="mvs">${ic('bookmark',22)}<span>Mes enregistrés</span></button><button class="item" id="mvm">${ic('user',22)}<span>Mes publications</span></button><button class="item" id="mds">${ic('info',22)}<span>Économie de données : ${ECO()?'activée':'désactivée'}</span></button></div><p class="mut" style="font-size:13px;margin-top:4px">Les publications sont visibles par tout le monde.</p>`);
$('mvv').onclick=()=>{closeSheet();pick('video')};$('mvi').onclick=()=>{closeSheet();pick('image')};$('mvs').onclick=()=>{closeSheet();openSaved()};$('mvm').onclick=()=>{closeSheet();openCreator(me.id)};$('mds').onclick=()=>{localStorage.setItem('lt_dsave',ECO()?'0':'1');closeSheet();toast(ECO()?'Économie de données activée':'Qualité normale (plus de données)');remount()}}
function setTag(t){tag=t;mode='foryou';if($('v-vibes').hidden)show('vibes');else remount()}
function remount(){if(!built)return;if(main)main.destroy();const sec=$('v-vibes');sec.querySelectorAll('.vtabs button').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));sec.querySelectorAll('.vkind [data-k]').forEach(b=>b.classList.toggle('on',b.dataset.k===kind));
const tc=$('vtgc');tc.hidden=!tag;tc.innerHTML=tag?E(tag)+' '+ic('close',14):'';
main=feed($('vsl'),{mode,kind,tag,cache:!tag,onTag:setTag,
empty:()=>mode==='following'?'<div class="vemp"><p>Les publications des créateurs que tu suis apparaîtront ici.</p><button class="btn" data-a="noop" id="vgo" style="width:auto;padding:10px 22px">Découvrir « Pour toi »</button></div>':'<div class="vemp"><p>'+(tag?'Aucune publication avec '+E(tag)+' pour le moment.':'Aucune publication pour le moment.<br>Publie la première.')+'</p></div>'});
$('vsl').onclick=e=>{if(e.target.id==='vgo'){mode='foryou';remount()}};
$('vsl').querySelectorAll('[data-v="snd"]').forEach(b=>b.innerHTML=sndIcon());main.sync()}
function measure(){const n=document.querySelector('nav');document.documentElement.style.setProperty('--nh',(n?n.offsetHeight:64)+'px')}
addEventListener('resize',measure);
document.addEventListener('visibilitychange',()=>{if(!main||$('v-vibes').hidden||pageEl||viewEl)return;document.hidden?main.pause():main.resume()});
const current=()=>view||(!$('v-vibes').hidden&&!pageEl?main:null);
document.addEventListener('keydown',e=>{const A=current();if(!A||!$('ov').hidden||/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName))return;
if(e.key==='ArrowDown'){e.preventDefault();A.next(1)}else if(e.key==='ArrowUp'){e.preventDefault();A.next(-1)}else if(e.key==='m'||e.key==='M')toggleSound();else if(e.key===' '){e.preventDefault();A.toggle()}else if(e.key==='l'||e.key==='L')A.like();
else if(e.key==='Escape'){if(viewEl)closeView();else if(pageEl)closePage()}});
/* Appelé par show() à chaque changement d'onglet */
let leftAt=0;
function tab(v){measure();if(v!=='vibes'){if(main){main.pause();leftAt=Date.now()}return}if(!built)build();
if(!main)remount();else if(!pageEl&&!viewEl){if(leftAt&&Date.now()-leftAt>120000&&mode==='foryou'&&!tag){leftAt=0;toast('Nouvelles vidéos pour toi');remount()}else main.resume()}}
/* Tirer vers le bas depuis la première vidéo = nouveau fil */
(()=>{let y0=null,dy=0;const sl=()=>$('vsl');
document.addEventListener('touchstart',e=>{const s=sl();y0=null;if(!s||$('v-vibes').hidden||pageEl||viewEl||!s.contains(e.target)||s.scrollTop>4||!main||main.S.act>0)return;y0=e.touches[0].clientY;dy=0},{passive:true});
document.addEventListener('touchmove',e=>{if(y0===null)return;dy=e.touches[0].clientY-y0},{passive:true});
document.addEventListener('touchend',()=>{if(y0!==null&&dy>110&&mode==='foryou'&&!tag&&main&&main.S.act<=0&&$('vsl').scrollTop<=4){toast('Actualisation…');remount()}y0=null;dy=0},{passive:true})})();
return{tab,openPost,openCreator,openSaved,setTag,closeView,closePage}})();
window.Vibes=Vibes;
