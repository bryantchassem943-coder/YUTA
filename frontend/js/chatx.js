/* Conversation, suite : menu à trois points, recherche, médias et liens, fiche du contact, thèmes (fond d'écran, couleur des messages),
   panneau emoji/stickers du clavier, réactions et actions sur un message, réponses aux moments. */
function shrinkTo(f,max,q,blob){return new Promise((ok,ko)=>{const im=new Image();im.onload=()=>{const s=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(im.src);
blob?c.toBlob(b=>b?ok(b):ko(new Error('Image illisible')),'image/jpeg',q):ok(c.toDataURL('image/jpeg',q))};im.onerror=()=>ko(new Error('Image illisible'));im.src=URL.createObjectURL(f)})}
const CX=(()=>{
let pn=null,subOpen=false,themeDraft=null;
/* ---------- Thèmes ---------- */
const TK=()=>'lamello_ct_'+me.id,ck=()=>cur.type+':'+cur.id;
const tload=()=>{try{return JSON.parse(localStorage.getItem(TK())||'{}')}catch(e){return{}}};
const tsave=o=>{try{localStorage.setItem(TK(),JSON.stringify(o));return true}catch(e){toast('Espace de stockage plein');return false}};
const themeOf=()=>{const s=tload();return(s.chats&&s.chats[ck()])||s.all||null};
const WCOL=['#F3EFE4','#E3F4EC','#DDEBFA','#FBE3E8','#EAE3F7','#FFF3C9','#CFD8DC','#2B3A67','#101C38','#0B0F1A'];
const WGRAD=[['linear-gradient(160deg,#FFB88C,#FF6F91)','Coucher de soleil'],['linear-gradient(160deg,#36D1DC,#5B86E5)','Océan'],['linear-gradient(160deg,#A8E063,#2D6A4F)','Forêt'],['linear-gradient(160deg,#243B55,#141E30)','Nuit'],['linear-gradient(160deg,#FFE0C2,#FFC2D4)','Pêche'],['linear-gradient(160deg,#A18CD1,#FBC2eb)','Aurore']];
const WPAT=[['dots','#E3F4EC','Points'],['waves','#DDEBFA','Vagues'],['diamonds','#FFF3C9','Losanges'],['grid','#2B3A67','Grille']];
const MINE=['#FF704F','#E4572E','#1B998B','#2F80ED','#7A5AF8','#D6336C','#2B3A67','#F2C94C','#A9E6D0','#FFFFFF'];
const lum=h=>{h=String(h).replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=parseInt(h,16),r=n>>16&255,g=n>>8&255,b=n&255;return(.299*r+.587*g+.114*b)/255};
const PATS={dots:s=>`<circle cx='10' cy='10' r='2.2' fill='${s}'/><circle cx='32' cy='32' r='2.2' fill='${s}'/>`,
waves:s=>`<path d='M0 14q11-10 22 0t22 0M0 36q11-10 22 0t22 0' fill='none' stroke='${s}' stroke-width='2'/>`,
diamonds:s=>`<path d='M22 4l10 10-10 10-10-10zM0 26l10 10-10 10zM44 26l-10 10 10 10z' fill='none' stroke='${s}' stroke-width='2'/>`,
grid:s=>`<path d='M0 .5h44M.5 0v44' stroke='${s}' stroke-width='1'/>`};
const patUrl=(id,base)=>{const s=lum(base)>.5?'%23000000':'%23ffffff',op=lum(base)>.5?'.10':'.12';
return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' opacity='${op}'>${(PATS[id]||PATS.dots)(lum(base)>.5?'#000':'#fff')}</svg>`)}")`};
function paint(el,t,img){const w=t&&t.w;let bg='',col='',sz='';
if(w){if(w.t==='c')col=w.v;else if(w.t==='g')bg=w.v;else if(w.t==='p'){col=w.c;bg=patUrl(w.v,w.c);sz='44px 44px'}else if(w.t==='img'&&img){bg=`url("${img}")`;sz='cover'}}
el.style.backgroundColor=col;el.style.backgroundImage=bg;el.style.backgroundSize=sz;el.style.backgroundPosition='center';el.style.boxShadow=t&&t.dim?`inset 0 0 0 999px rgba(0,0,0,${t.dim/100})`:'';
const mc=t&&t.mine;(el.id==='cmbg'?$('chat'):el).style.setProperty('--mine',mc||'var(--acc)');(el.id==='cmbg'?$('chat'):el).style.setProperty('--minetxt',mc&&lum(mc)>.62?'#101C38':'#fff');(el.id==='cmbg'?$('chat'):el).style.setProperty('--rd',mc&&lum(mc)>.62?'#1B998B':'#A9E6D0')}
async function applyTheme(){if(!cur)return;const t=themeOf();let img=null;if(t&&t.w&&t.w.t==='img'&&t.w.s)img=await KV.get('u'+me.id+'/wp/'+t.w.s);if(!cur)return;paint($('cmbg'),t,img)}
function themeSheet(){const saved=themeOf(),d=JSON.parse(JSON.stringify(saved||{w:null,dim:0,mine:null}));let img=null,done=false;
if(!d.dim)d.dim=0;
const sw=(a,css,lab,on)=>`<button class="tsw${on?' on':''}" data-w='${a}' style="${css}" aria-label="${E(lab)}"></button>`;
const isW=(t,k,v)=>d.w&&d.w.t===t&&d.w[k]===v;
sheet(`<h2>Thème de la discussion</h2><div class="tpv" id="tpv"><div class="mb">Salut, ça va ?<small>10:41</small></div><div class="mb me">Oui, et toi ?<small>10:42</small></div></div>
<h3>Fond d’écran</h3><div class="twg" id="twg">
<button class="tsw${!d.w?' on':''}" data-w='{"none":1}' style="background:var(--bg);border:1px solid var(--line)" aria-label="Par défaut"></button>
${WCOL.map(c=>sw(JSON.stringify({t:'c',v:c}),'background:'+c,'Couleur',isW('c','v',c))).join('')}
${WGRAD.map(g=>sw(JSON.stringify({t:'g',v:g[0]}),'background:'+g[0],g[1],isW('g','v',g[0]))).join('')}
${WPAT.map(p=>sw(JSON.stringify({t:'p',v:p[0],c:p[1]}),`background-color:${p[1]};background-image:${patUrl(p[0],p[1])};background-size:44px 44px`,p[2],isW('p','v',p[0]))).join('')}
<button class="tsw tgal${d.w&&d.w.t==='img'?' on':''}" id="tgal" aria-label="Photo de la galerie">${ic('image',22)}</button></div><input id="twf" type="file" accept="image/*" hidden>
<h3>Assombrir le fond</h3><input id="tdim" type="range" min="0" max="70" value="${d.dim}" style="padding:0;margin-bottom:6px">
<h3>Couleur de mes messages</h3><div class="twg" id="tmn">${MINE.map(c=>`<button class="tsw${(d.mine||MINE[0])===c?' on':''}" data-m="${c}" style="background:${c};border:1px solid var(--line)" aria-label="Couleur"></button>`).join('')}</div>
<button class="btn" id="tsv" style="margin-top:14px">Enregistrer pour cette discussion</button><button class="btn alt" id="tsa" style="margin-top:8px">Enregistrer pour toutes les discussions</button><button class="btn alt" id="trs" style="margin-top:8px">Réinitialiser</button>`);
const live=()=>{paint($('tpv'),d,img||draftImg);if(cur)paint($('cmbg'),d,img||draftImg)};let draftImg=null;
if(d.w&&d.w.t==='img'&&d.w.s)KV.get('u'+me.id+'/wp/'+d.w.s).then(x=>{draftImg=x;live()});
const mark=(box,pred)=>box.querySelectorAll('button').forEach(b=>b.classList.toggle('on',pred(b)));
live();
$('twg').onclick=e=>{const b=e.target.closest('[data-w]');if(!b)return;const w=JSON.parse(b.dataset.w);d.w=w.none?null:w;mark($('twg'),x=>x===b);live()};
$('tmn').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;d.mine=b.dataset.m===MINE[0]?null:b.dataset.m;mark($('tmn'),x=>x===b);live()};
$('tdim').oninput=e=>{d.dim=+e.target.value;live()};
$('tgal').onclick=()=>$('twf').click();
$('twf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!f.type.startsWith('image/'))return toast('Choisis une photo');
try{img=await shrinkTo(f,1080,.72);d.w={t:'img'};mark($('twg'),x=>x.id==='tgal');live()}catch(x){toast(x.message||'Image illisible')}};
const persist=async scope=>{const s=tload();s.chats=s.chats||{};const key=scope==='all'?'all':ck();
if(d.w&&d.w.t==='img'){const data=img||draftImg;if(!data)return toast('Photo introuvable : choisis-la de nouveau');d.w.s=key;await KV.set('u'+me.id+'/wp/'+key,data)}
if(scope==='all'){s.all=d;delete s.chats[ck()]}else s.chats[ck()]=d;
if(!tsave(s))return;done=true;closeSheet();toast(scope==='all'?'Thème appliqué à toutes les discussions':'Thème enregistré');applyTheme()};
$('tsv').onclick=()=>persist('chat');$('tsa').onclick=()=>persist('all');
$('trs').onclick=()=>{d.w=null;d.dim=0;d.mine=null;img=draftImg=null;$('tdim').value=0;mark($('twg'),x=>x.dataset.w==='{"none":1}');mark($('tmn'),x=>x.dataset.m===MINE[0]);live()};
window.onSheetClose=()=>{if(!done)applyTheme()}}
/* ---------- Panneau emoji / stickers du clavier ---------- */
function closePanel(){if(!pn)return;pn.remove();pn=null;$('cpn').hidden=true;$('cem').innerHTML=ic('smile',22)}
function togglePanel(){if(pn)return closePanel();if(!cur)return;
pn=ST.panel({emojiOnly:cur.type==='ai',emoji:e=>{const i=$('ct'),a=i.selectionStart==null?i.value.length:i.selectionStart,b=i.selectionEnd==null?a:i.selectionEnd;i.value=i.value.slice(0,a)+e+i.value.slice(b);try{i.setSelectionRange(a+e.length,a+e.length)}catch(x){}},
sticker:c=>{closePanel();sendMsg(c)}});$('cpn').appendChild(pn);$('cpn').hidden=false;$('cem').innerHTML=ic('kbd',22);$('ct').blur()}
/* ---------- Menu à trois points ---------- */
function closeMenu(){$('cmn').hidden=true;subOpen=false}
function openMenu(){if(!cur)return;const f=CL.P(cur.type,cur.id),ai=cur.type==='ai',g=cur.type==='group';
const it=(a,i,l,x)=>`<button data-x="${a}">${ic(i,20)}<span>${l}</span>${x||''}</button>`;
$('cmn').innerHTML=(ai?'':it('contact',g?'users':'user',g?'Infos du groupe':'Afficher le contact'))+it('search','search','Rechercher')+(ai?'':it('media','image','Médias, liens et vocaux'))
+it('mute',f.muted?'bell':'belloff',f.muted?'Réactiver les notifications':'Mode silencieux')+it('theme','palette','Thème de la discussion')+it('more','list','Plus',ic(subOpen?'chevu':'chevd',18))
+(subOpen?`<div class="cmsub">${it('pin','pin',f.pinnedAt?'Désépingler':'Épingler en haut')}${it('arc','archive',f.archived?'Désarchiver':'Archiver')}${it('fav','star',f.favorite?'Retirer des favoris':'Ajouter aux favoris')}${cur.type==='dm'?it('rep','flag','Signaler'):''}</div>`:'');$('cmn').hidden=false}
$('cmore').onclick=e=>{e.stopPropagation();if(!$('cmn').hidden)return closeMenu();subOpen=false;openMenu()};
document.addEventListener('click',e=>{if(!e.target.closest('#cmn'))closeMenu()});
$('cmn').onclick=e=>{e.stopPropagation();const b=e.target.closest('[data-x]');if(!b||!cur)return;const a=b.dataset.x,f=CL.P(cur.type,cur.id);
if(a==='more'){subOpen=!subOpen;return openMenu()}closeMenu();
const set=p=>CL.setPref(cur.type,cur.id,p);
({contact,search:startSearch,media:()=>gallery('m'),theme:themeSheet,
mute:()=>{set({muted:!f.muted});toast(f.muted?'Notifications réactivées':'Mode silencieux activé')},
pin:()=>set({pinned:!f.pinnedAt}),fav:()=>{set({favorite:!f.favorite});toast(f.favorite?'Retiré des favoris':'Ajouté aux favoris')},
arc:()=>{set({archived:!f.archived});if(!f.archived){toast('Discussion archivée');closeChat()}else toast('Discussion désarchivée')},
rep:()=>report('user',cur.id)})[a]()};
/* ---------- Recherche dans la discussion ---------- */
const plain=c=>typeof c==='string'&&!/^(data:|::|https:\/\/res\.)/.test(c);
function compute(){qs.hits=[];if(qs.q){const l=qs.q.toLowerCase();msgs.forEach((m,i)=>{if(plain(m.content)&&m.content.toLowerCase().includes(l))qs.hits.push(i)})}}
function count(){$('csn').textContent=qs.q?(qs.hits.length?(qs.i+1)+'/'+qs.hits.length:'0'):''}
function toHit(){const el=$('cm').querySelector('.mb.hit');if(el)el.scrollIntoView({block:'center'})}
function runSearch(q){qs.q=q;compute();qs.i=Math.max(0,qs.hits.length-1);count();drawChat();if(qs.q)toHit()}
function startSearch(){$('csb').hidden=false;$('csi').value='';qs.q='';qs.hits=[];count();$('csi').focus()}
function closeSearch(){if($('csb').hidden)return false;$('csb').hidden=true;$('csi').blur();qs.q='';qs.hits=[];qs.i=0;drawChat();return true}
function step(d){if(!qs.hits.length)return;qs.i=(qs.i+d+qs.hits.length)%qs.hits.length;count();drawChat();toHit()}
$('csi').oninput=()=>runSearch($('csi').value.trim());$('csi').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();step(e.shiftKey?1:-1)}};
$('csu').onclick=()=>step(-1);$('csd2').onclick=()=>step(1);$('csx').onclick=closeSearch;
$('csu').innerHTML=ic('chevu',22);$('csd2').innerHTML=ic('chevd',22);$('csx').innerHTML=ic('close',22);$('csi2').innerHTML=ic('search',20);
function refreshSearch(){if(!qs.q)return;const old=qs.hits[qs.i];compute();const k=qs.hits.indexOf(old);qs.i=k>=0?k:Math.max(0,qs.hits.length-1);count()}
/* ---------- Médias, liens et vocaux ---------- */
const IMGRE=/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=]+$/i;
function gallery(tab){const im=[],vi=[],li=[],au=[];
msgs.forEach(m=>{const c=m.content;if(typeof c!=='string')return;if(IMGRE.test(c))im.push(m);else if(LKV.test(c))vi.push(m);else if(LK_AUDIO.test(c))au.push(m);else if(!c.startsWith('::')){const u=c.match(URLRE);if(u)li.push({m,u})}});
const media=[...im,...vi].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)),n=a=>a.length?' '+a.length:'';
const who=m=>m.sender_id===me.id?'Moi':(cur.type==='group'?(m.senderName||'Membre'):cur.name);
let body;
if(tab==='m')body=media.length?`<div class="gmg">${media.map(m=>IMGRE.test(m.content)?`<button data-gi="${msgs.indexOf(m)}"><img src="${m.content}" alt="Photo"></button>`:`<button data-gv="${msgs.indexOf(m)}"><img src="${E(vurl(m.content,'so_0,w_240').replace(/\.\w+$/,'.jpg'))}" alt="Vidéo"><span class="gpl">${ic('play',22,true)}</span></button>`).join('')}</div>`:'<p class="empty">Aucune photo ni vidéo dans cette discussion</p>';
else if(tab==='l')body=li.length?[...li].reverse().map(x=>x.u.map(u=>`<a class="row" href="${E(u)}" target="_blank" rel="noopener noreferrer">${ic('link',22)}<div class="b"><b style="word-break:break-all;font-weight:600">${E(u)}</b><small>${E(who(x.m))} · ${when(x.m.created_at)}</small></div></a>`).join('')).join(''):'<p class="empty">Aucun lien dans cette discussion</p>';
else body=au.length?[...au].reverse().map(m=>`<div class="row" style="display:block"><small style="display:block;margin-bottom:4px">${E(who(m))} · ${when(m.created_at)}</small><audio controls src="${m.content}" style="width:100%"></audio></div>`).join(''):'<p class="empty">Aucun message vocal dans cette discussion</p>';
sheet(`<h2>Médias, liens et vocaux</h2><div class="gtb"><button data-t="m" class="${tab==='m'?'on':''}">Médias${n(media)}</button><button data-t="l" class="${tab==='l'?'on':''}">Liens${n(li)}</button><button data-t="v" class="${tab==='v'?'on':''}">Vocaux${n(au)}</button></div><div>${body}</div>`);
document.querySelectorAll('#sh [data-t]').forEach(b=>b.onclick=()=>gallery(b.dataset.t));
document.querySelectorAll('#sh [data-gi]').forEach(b=>b.onclick=()=>openImg(msgs[+b.dataset.gi].content));
document.querySelectorAll('#sh [data-gv]').forEach(b=>b.onclick=()=>sheet(`<video controls autoplay playsinline src="${E(vurl(msgs[+b.dataset.gv].content,'f_auto,q_auto,w_720'))}" style="width:100%;max-height:70vh;border-radius:12px;background:#000"></video>`))}
/* ---------- Fiche du contact ---------- */
async function contact(){if(!cur)return;if(cur.type==='group')return window.groupInfo&&groupInfo();if(cur.type!=='dm')return;const c=cur;
sheet('<p class="empty">Chargement…</p>');
try{const r=await(await fetch('/api/users/'+c.id+'/profile',{headers:hdr()})).json();if(!r.success)throw new Error(r.message||'Profil indisponible');const p=r.data,n=((p.firstName||'')+' '+(p.lastName||'')).trim();
sheet(`<div style="text-align:center;padding-top:6px">${ava(p.id,n,p.avatar,96,true)}<h2 style="margin-top:8px">${E(n)}${p.isVerified?' <span class="mut" style="font-size:13px;font-weight:600">(vérifié)</span>':''}</h2>
<p class="mut" style="margin:4px 0 14px"><b id="cfo">${fmtN(p.followers)}</b> abonnés · ${fmtN(p.following)} abonnements · ${fmtN(p.posts)} publications</p>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px"><button class="btn alt" id="cca">${ic('phone',18)} Audio</button><button class="btn alt" id="ccv">${ic('video',18)} Vidéo</button></div></div>
<div class="grp">${p.isMe?'':`<button class="item" id="cfw">${ic('invite',22)}<span id="cfwt">${p.isFollowing?'Ne plus suivre':'Suivre'}</span></button>`}${p.posts?`<button class="item" id="cpo">${ic('play',22)}<span>Voir ses publications</span></button>`:''}${p.shopSlug?`<a class="item" href="/boutique.html?slug=${encodeURIComponent(p.shopSlug)}">${ic('shop',22)}<span>Voir sa boutique</span></a>`:''}
<button class="item" id="cmd">${ic('image',22)}<span>Médias, liens et vocaux</span></button><button class="item red" id="crp">${ic('flag',22)}<span>Signaler</span></button></div>`);
$('cca').onclick=()=>{closeSheet();startCall('dm',p.id,'audio',n)};$('ccv').onclick=()=>{closeSheet();startCall('dm',p.id,'video',n)};
$('cmd').onclick=()=>gallery('m');$('crp').onclick=()=>{closeSheet();report('user',p.id)};
if($('cpo'))$('cpo').onclick=()=>{closeSheet();window.Vibes&&Vibes.openCreator(p.id)};
if($('cfw'))$('cfw').onclick=async()=>{let on=$('cfwt').textContent==='Suivre';try{const d=await(await fetch('/api/users/'+p.id+'/follow',{method:on?'POST':'DELETE',headers:hdr()})).json();if(!d.success)throw new Error(d.message||'Action impossible');$('cfwt').textContent=on?'Ne plus suivre':'Suivre';$('cfo').textContent=fmtN(d.data.followers)}catch(e){toast(e.message||'Connexion indisponible')}}}
catch(e){closeSheet();toast(e.message||'Connexion indisponible')}}
$('cn').onclick=()=>contact();
/* ---------- Actions sur un message et réactions ---------- */
async function react(m,emoji){if(!m||!m.id||!cur)return;try{const d=await(await fetch('/api/reactions',{method:'POST',headers:hdr(),body:JSON.stringify({kind:cur.type==='group'?'group':'dm',messageId:m.id,emoji})})).json();if(!d.success)throw new Error(d.message||'Réaction impossible');m.reactions=d.data.reactions;drawChat()}catch(e){toast(e.message||'Connexion indisponible')}}
function msgMenu(i){const m=msgs[i];if(!m||!cur)return;const c=m.content,mine=m.sender_id===me.id,ai=cur.type==='ai',st=ST.isSticker(c),dm=cur.type==='dm';
const canRx=!ai&&m.id&&c!=null,mineRx=((m.reactions||[]).find(r=>r.mine)||{}).emoji;
const text=typeof c==='string'&&!c.startsWith('data:')&&!st&&!LKV.test(c);
const edit=mine&&dm&&m.id&&text&&!c.startsWith('::')&&!/^https:\/\//.test(c);
const cust=st&&c.startsWith(ST.PRE+'https://')&&!ST.mine.some(s=>ST.PRE+s.url===c);
const del=mine&&m.id&&c!=null&&!ai;
const rows=[!ai&&m.id&&c!=null&&['rpl','reply','Répondre'],text&&['cp','copy','Copier'],edit&&['ed','edit','Modifier'],cust&&['stk','sticker','Ajouter à mes stickers'],!mine&&dm&&m.id&&c!=null&&['rp','flag','Signaler'],del&&['dl','trash','Supprimer']].filter(Boolean);
if(!canRx&&!rows.length)return;
sheet(`${canRx?`<div class="qrx">${ST.QUICK.map(e=>`<button data-q="${E(e)}" class="${mineRx===e?'on':''}">${e}</button>`).join('')}<button data-q="+" aria-label="Plus d’emojis">${ic('plus',22)}</button></div>`:''}${rows.length?`<div class="grp" style="margin-top:12px">${rows.map(r=>`<button class="item${r[0]==='dl'||r[0]==='rp'?' red':''}" data-k="${r[0]}">${ic(r[1],22)}<span>${r[2]}</span></button>`).join('')}</div>`:''}`);
document.querySelectorAll('#sh [data-q]').forEach(b=>b.onclick=()=>{closeSheet();if(b.dataset.q==='+')ST.pickEmoji(e=>react(m,e));else react(m,b.dataset.q)});
const act={
rpl:()=>{closeSheet();setReply(i)},
cp:()=>{closeSheet();navigator.clipboard?navigator.clipboard.writeText(rpUnwrap(c)).then(()=>toast('Message copié')):toast('Copie indisponible ici')},
ed:()=>{sheet(`<h2>Modifier le message</h2><input id="edt" maxlength="2000" value="${E(c)}" style="margin-top:10px"><button class="btn" id="edk">Enregistrer</button>`);$('edt').focus();
const go=async()=>{const t=$('edt').value.trim();if(!t||t===c)return closeSheet();closeSheet();const r=await(await fetch('/api/messages/'+m.id,{method:'PUT',headers:hdr(),body:JSON.stringify({content:t})})).json();if(!r.success)toast(r.message||'Modification impossible');syncChat()};$('edk').onclick=go;$('edt').onkeydown=e=>{if(e.key==='Enter')go()}},
stk:async()=>{closeSheet();try{await ST.addUrl(c.slice(ST.PRE.length));toast('Sticker ajouté à tes stickers')}catch(e){toast(e.message||'Ajout impossible')}},
rp:()=>{closeSheet();report('message',m.id)},
dl:async()=>{closeSheet();if(!confirm('Supprimer ce message ?'))return;const u=cur.type==='group'?'/api/groups/'+cur.id+'/messages/'+m.id:'/api/messages/'+m.id;const r=await(await fetch(u,{method:'DELETE',headers:hdr()})).json();if(!r.success)toast(r.message||'Suppression impossible');syncChat()}};
document.querySelectorAll('#sh [data-k]').forEach(b=>b.onclick=act[b.dataset.k]);if(st)ST.loadMine()}
let lt,lx,ly;
$('cm').addEventListener('click',e=>{const rx=e.target.closest('[data-rx]');if(rx){const b=rx.closest('[data-mi]');if(b)react(msgs[+b.dataset.mi],rx.dataset.rx);return}
if(e.target.closest('a,img,video,audio'))return;const b=e.target.closest('[data-mi]');if(b&&cur)msgMenu(+b.dataset.mi)});
$('cm').addEventListener('touchstart',e=>{const b=e.target.closest('[data-mi]');if(!b)return;const t=e.touches[0];lx=t.clientX;ly=t.clientY;lt=setTimeout(()=>{LPT=Date.now();msgMenu(+b.dataset.mi)},450)},{passive:true});
$('cm').addEventListener('touchmove',e=>{const t=e.touches[0];if(Math.abs(t.clientX-lx)>8||Math.abs(t.clientY-ly)>8)clearTimeout(lt)},{passive:true});
['touchend','touchcancel'].forEach(n=>$('cm').addEventListener(n,()=>clearTimeout(lt),{passive:true}));
let sw=null;
$('cm').addEventListener('touchstart',e=>{const b=e.target.closest('[data-mi]');if(!b||e.touches.length>1){sw=null;return}const t=e.touches[0];sw={b,x:t.clientX,y:t.clientY,dx:0,on:false}},{passive:true});
$('cm').addEventListener('touchmove',e=>{if(!sw)return;const t=e.touches[0],dx=t.clientX-sw.x,dy=t.clientY-sw.y;if(!sw.on){if(Math.abs(dy)>14&&Math.abs(dy)>Math.abs(dx)){sw=null;return}if(Math.abs(dx)>14&&Math.abs(dx)>Math.abs(dy)*1.5)sw.on=true;else return}
sw.dx=Math.max(-90,Math.min(90,dx));sw.b.style.transition='none';sw.b.style.transform='translateX('+sw.dx+'px)'},{passive:true});
const swEnd=()=>{if(!sw)return;const b=sw.b,go=sw.on&&Math.abs(sw.dx)>=60;b.style.transition='transform .2s';b.style.transform='';if(go){if(navigator.vibrate)navigator.vibrate(15);setReply(+b.dataset.mi)}sw=null};
['touchend','touchcancel'].forEach(n=>$('cm').addEventListener(n,swEnd,{passive:true}));
$('cm').addEventListener('contextmenu',e=>{const b=e.target.closest('[data-mi]');if(!b)return;e.preventDefault();msgMenu(+b.dataset.mi)});
$('cem').onclick=togglePanel;$('ct').onfocus=closePanel;
const fmtN=n=>{n=+n||0;return n<1e3?String(n):n<1e4?(n/1e3).toFixed(1).replace('.',',').replace(',0','')+' K':n<1e6?Math.round(n/1e3)+' K':(n/1e6).toFixed(1).replace('.',',').replace(',0','')+' M'};window.fmtN=fmtN;
function reset(){closePanel();closeMenu();$('csb').hidden=true;qs.q='';qs.hits=[];qs.i=0}
function escape_(){if($('csb')&&!$('csb').hidden){closeSearch();return true}if(pn){closePanel();return true}if(!$('cmn').hidden){closeMenu();return true}return false}
return{reset,applyTheme,refreshSearch,escape:escape_,contact,gallery,msgMenu,react,themeSheet,fmtN}})();

/* ---------- Réponses aux moments : texte, emoji rapide ou sticker ---------- */
const MR=(()=>{const QK=['❤️','😂','😮','😍','😢','🙏','👏'];let pn=null,m0=null;
$('mvq').innerHTML=QK.map(e=>`<button data-e="${e}">${e}</button>`).join('');$('mvsm').innerHTML=ic('smile',24);$('mvsd').innerHTML=ic('send',22);
const hold=on=>window.mHold&&mHold(on);
function closePn(){if(pn){pn.remove();pn=null;$('mvpn').hidden=true;$('mvsm').innerHTML=ic('smile',24)}}
function fly(e){const s=document.createElement('span');s.className='mvfly';s.textContent=e;$('mv').appendChild(s);setTimeout(()=>s.remove(),1200)}
async function send(text,burst){if(!m0)return false;try{const r=await(await fetch('/api/moments/'+m0.id+'/reply',{method:'POST',headers:hdr(),body:JSON.stringify({text})})).json();if(!r.success)throw new Error(r.message||'Envoi impossible');if(burst)fly(burst);toast('Réponse envoyée');load();return true}catch(e){toast(e.message||'Connexion indisponible');return false}}
const upd=()=>{const has=$('mvin').value.trim().length>0;$('mvsd').hidden=!has};
$('mvq').onclick=async e=>{const b=e.target.closest('[data-e]');if(b)await send(b.dataset.e,b.dataset.e)};
$('mvin').onfocus=()=>{closePn();hold(true)};
$('mvin').onblur=()=>{setTimeout(()=>{if(!pn&&document.activeElement!==$('mvin')&&!$('mvin').value.trim())hold(false)},150)};
$('mvin').oninput=upd;
const go=async()=>{const t=$('mvin').value.trim();if(!t)return;if(await send(t)){$('mvin').value='';upd();$('mvin').blur();closePn();hold(false)}};
$('mvsd').onclick=go;$('mvin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go()}};
$('mvsm').onclick=()=>{if(pn){closePn();return $('mvin').focus()}$('mvin').blur();hold(true);
pn=ST.panel({emoji:e=>{$('mvin').value+=e;upd()},sticker:async c=>{if(await send(c)){closePn();hold(false)}}});$('mvpn').appendChild(pn);$('mvpn').hidden=false;$('mvsm').innerHTML=ic('kbd',24)};
return{show(m){m0=m;closePn();$('mvin').value='';upd();$('mvin').blur();$('mvr').hidden=!!m.mine},hide(){m0=null;closePn();$('mvr').hidden=true;$('mvin').blur()}}})();
window.CX=CX;
window.MR=MR;
