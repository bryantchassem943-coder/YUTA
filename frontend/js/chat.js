/* Conversations : privées, groupes et assistant Lama (écran intégré, messages gardés hors ligne) */
let cur=null,msgs=[],rec=null,chunks=[],rt,stick=true;
const qs={q:'',hits:[],i:0};
const LKV=/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/video\/upload\/[A-Za-z0-9_\-.\/,%]+$/;
const LKAU=/^data:audio\/(webm|ogg|mpeg|mp4|wav|x-m4a)(;codecs=[a-z0-9.,]+)?;base64,[A-Za-z0-9+\/=]+$/i;
function voice(c,m,i,mine){let x=(m.id||i+7)*2654435761>>>0;const bars=Array.from({length:34},(_,k)=>{x=(x*1664525+1013904223)>>>0;const h=5+((x>>>8)%19)*(1-Math.abs(k-17)/38);return `<i style="height:${Math.round(h)}px"></i>`}).join('');
const who=mine?me:{id:cur&&cur.id,firstName:cur&&cur.name,avatar:cur&&cur.av};const av=cur&&cur.type==='dm'&&!mine?ava(cur.id,cur.name,cur.av,40,true):ava(me.id,me.firstName,me.avatar,40,true);
return `<div class="vn"><button class="vnp" data-vn aria-label="Lecture">${ic('play',22)}</button><div class="vnb"><div class="vnw" style="--p:0">${bars}</div><span class="vnt">0:00</span></div><div class="vna">${av}<span class="vnmic">${ic('mic',12)}</span></div><button class="vns" data-vs>1×</button><audio preload="metadata" src="${c}"></audio></div>`}
const isPic=c=>typeof c==='string'&&(CIMG.test(c)||/^data:image\//.test(c));
const CIMG=/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[A-Za-z0-9_\-.\/,%]+$/;
const RPRE=/^::re::([^:]*)::([\s\S]*)$/;let rpl=null;
const rpUnwrap=c=>{const x=RPRE.exec(c||'');return x?x[2]:c};
const rpSnip=c=>{c=rpUnwrap(c);return LKV.test(c)?'Vidéo':CIMG.test(c)||(c||'').startsWith('data:image')?'Photo':LKAU.test(c)?'Message vocal':(c||'').startsWith('::sticker::')?'Sticker':String(c||'').slice(0,90)};
function drawReplyBar(){let b=$('rpb');if(!rpl){if(b)b.remove();return}if(!b){b=document.createElement('div');b.id='rpb';$('ct').closest('.cf').before(b)}
b.innerHTML=`<div class="rpq"><b>${E(rpl.n)}</b><span>${E(rpl.t)}</span></div><button aria-label="Annuler">✕</button>`;b.querySelector('button').onclick=()=>{rpl=null;drawReplyBar()}}
function setReply(i){const m=msgs[i];if(!m||m.content==null||!cur||cur.type==='ai'||!m.id)return;rpl={n:m.sender_id===me.id?'Toi':(m.senderName||cur.name||''),t:rpSnip(m.content)};drawReplyBar();$('ct').focus()}
const CALLRE=/^::call::(audio|video):(ended|missed|declined):(\d{1,6})$/;
const EMOJI_ONLY=/^(?:\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*)*\s*){1,3}$/u;
const emojiOnly=c=>typeof c==='string'&&c.length<=30&&EMOJI_ONLY.test(c);
const ob=()=>{try{return JSON.parse(localStorage.getItem('lamello_out')||'[]')}catch(e){return[]}};
const mkey=c=>{c=c||cur;return 'u'+me.id+'/m/'+c.type+'/'+c.id},lkey=()=>'lamello_lama_'+me.id;
const pendingFor=c=>ob().filter(o=>o.to===c.id&&(o.type||'dm')===c.type).map(o=>({sender_id:me.id,content:o.content,created_at:o.t,pending:true}));
const dur=s=>{s=+s;return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
/* Texte d'un message : liens cliquables, ou mots trouvés surlignés pendant une recherche */
const URLRE=/\bhttps?:\/\/[^\s<]+/g;
function txt(c){if(qs.q){const re=new RegExp(qs.q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');let o='',l=0,m;while((m=re.exec(c))){o+=E(c.slice(l,m.index))+'<mark>'+E(m[0])+'</mark>';l=m.index+m[0].length;if(!m[0].length)re.lastIndex++}return(o+E(c.slice(l))).replace(/\n/g,'<br>')}
return E(c).replace(URLRE,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`).replace(/\n/g,'<br>')}
const safeBg=b=>/^#[0-9a-f]{3,8}$/i.test(b||'')?b:'#2b1466';
const isCloud=u=>typeof u==='string'&&/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/(image|video)\/upload\/[A-Za-z0-9_\-.\/,%]+$/.test(u);
/* Citation d'un moment auquel la personne répond */
function momentQuote(t){let side='';
if(t.kind==='text')side=`<span class="mqt" style="background:${safeBg(t.bg)}">${E((t.excerpt||'').slice(0,14))}</span>`;
else if(isCloud(t.mediaUrl))side=`<img src="${E(t.kind==='image'?th(t.mediaUrl,120):vurl(t.mediaUrl,'so_0,w_120').replace(/\.\w+$/,'.jpg'))}" alt="">`;
return `<div class="mq"><div><b>${ic('eye',13)} Moment</b><small>${t.kind==='text'?E((t.excerpt||'').slice(0,60)):t.kind==='image'?'Photo':'Vidéo'}</small></div>${side}</div>`}
function bub(m,i){const mine=m.sender_id===me.id,rp=RPRE.exec(m.content||''),c=rp?rp[2]:m.content,k=CALLRE.exec(c||'');let rq='';if(rp){try{const q=JSON.parse(decodeURIComponent(rp[1]));rq=`<div class="rq"><b>${E(String(q.n||''))}</b><span>${E(String(q.t||''))}</span></div>`}catch(e){}}
if(k){const vid=k[1]==='video',st=k[2],mo=vid?'vidéo':'vocal',sec=+k[3],bad=st!=='ended',
len=sec>=3600?Math.floor(sec/3600)+' h '+String(Math.floor(sec%3600/60)).padStart(2,'0'):sec>=60?Math.floor(sec/60)+' min':sec+' s',
sub=st==='ended'?len:st==='missed'?(mine?'Sans réponse':'Manqué'):'Refusé',
ar=`<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px;${mine?'':'transform:rotate(180deg)'}"><path d="M7 17 17 7M8 7h9v9"/></svg>`;
return `<div class="mb callb ${mine?'me':''}"><div class="cbi${bad?' bad':''}">${ic(vid?'video':'phone',20)}</div><div class="cbt"><b>Appel ${mo}</b><span class="${bad?'bad':''}">${ar} ${sub}</span></div><small>${when(m.created_at)}</small></div>`}
const stk=c!=null&&ST.isSticker(c),big=!stk&&emojiOnly(c);let h;
if(c==null)h='<i class="mut">Message supprimé</i>';else if(c===''||c==='data:media')h='<i class="mut">Média non téléchargé : ouvre la conversation avec une connexion</i>';
else if(stk)h=ST.render(c,150);
else if(LKV.test(c))h=`<video controls playsinline preload="metadata" src="${E(vurl(c,'f_auto,q_auto,w_480'))}" style="max-width:240px;border-radius:12px;display:block"></video>`;
else if(CIMG.test(c))h=`<img src="${E(th(c,520))}" data-big="${E(th(c,1600))}" loading="lazy" alt="Photo" onload="this.style.minHeight=0;this.style.background='none'" style="width:230px;max-width:100%;min-height:170px;background:rgba(127,127,127,.22);object-fit:cover;border-radius:12px;display:block;cursor:zoom-in">`;
else if(LKAU.test(c))h=voice(c,m,i,mine);
else if(c.startsWith('data:'))h=lkRenderMedia(c,'openImg','max-width:230px','max-width:230px;border-radius:12px;display:block','');
else h=big?`<span class="bigemo">${E(c.trim())}</span>`:txt(c);
const spk=cur&&cur.type==='ai'&&!mine&&typeof c==='string'&&c.length>1&&!m.typing?`<button class="spk" data-spk="${i}" aria-label="Écouter">${ic('volume',16)}</button>`:'';
const aimg=m.img?`<img src="${E(m.img)}" data-big="${E(m.img)}" alt="Photo" style="max-width:200px;border-radius:12px;display:block;margin-bottom:6px">`:'';
const who=cur&&cur.type==='group'&&!mine?`<b class="sn">${E(m.senderName||'')}</b>`:'';
const mq=m.meta&&m.meta.momentId&&c!=null?momentQuote(m.meta):'';
const act=c!=null&&cur&&(m.id||cur.type==='ai')?` data-mi="${i}"`:'';
const rx=m.reactions&&m.reactions.length?`<div class="rxs">${m.reactions.map(r=>`<button class="rx${r.mine?' me':''}" data-rx="${E(r.emoji)}" aria-label="Réaction ${E(r.emoji)}">${E(r.emoji)}${r.count>1?'<i>'+r.count+'</i>':''}</button>`).join('')}</div>`:'';
const hit=qs.hits.length&&qs.hits[qs.i]===i?' hit':'';
return `<div class="mb ${mine?'me':''}${stk||big?' st':''}${isPic(c)?' mi':''}${rx?' hasrx':''}${hit}"${act}>${who}${mq}${rq}${aimg}${h}${spk}<small class="${mine&&m.is_read?'rd':''}">${m.edited_at&&c!=null?'modifié · ':''}${when(m.created_at)}${m.pending?' · en attente':m.sending?' '+ic('clock',13):mine&&m.id&&cur&&cur.type==='dm'?' '+ic(m.is_read?'checks':'check',15):''}</small>${rx}</div>`}
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
function dayLabel(d){const t=new Date(d),n=new Date(),dd=Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(t.getFullYear(),t.getMonth(),t.getDate()))/864e5);
return dd<=0?'Aujourd’hui':dd===1?'Hier':dd<7?cap(t.toLocaleDateString('fr',{weekday:'long'})):t.toLocaleDateString('fr',{day:'numeric',month:'long',year:'numeric'})}
function drawChat(force){const b=$('cm'),near=stick||force||b.scrollHeight-b.scrollTop-b.clientHeight<140,top=b.scrollTop;let last='',h='';
msgs.forEach((m,i)=>{const d=new Date(m.created_at).toDateString();if(d!==last){last=d;h+=`<div class="dsep"><span>${dayLabel(m.created_at)}</span></div>`}h+=bub(m,i)});
b.innerHTML=msgs.length?h:'<p class="empty">Dis bonjour</p>';b.scrollTop=near?b.scrollHeight:top;stick=false}
function head(){const ai=cur.type==='ai';$('cn').innerHTML=(ai?`<span class="ava" style="width:38px;height:38px;background:var(--grad)">${ic('sparkle',20)}</span>`:grpAva(cur))+`<div style="min-width:0"><b>${E(cur.name)}</b><br><small style="opacity:.7">${ai?'Assistant IA':cur.type==='group'?'Groupe':(presence[cur.id]?'En ligne':'')}</small></div>`;
$('ccall').hidden=$('cvid').hidden=ai;$('cinfo').hidden=true;$('cph').hidden=$('cmic').hidden=false;$('cbn').hidden=true;aimgPending=null}
function grpAva(c){if(c.type==='group'){return c.av?`<img class="ava" style="width:38px;height:38px" src="${E(th(c.av,120))}" alt="">`:`<span class="ava" style="width:38px;height:38px;background:var(--grad)">${ic('users',20)}</span>`}return ava(c.id,c.name,c.av,38,true)}
/* Lama */
let aimgPending=null,speaking=false;
const WEL='Salut, je suis Lama, l’assistante de Lifetime. Pose-moi n’importe quelle question, écris ou parle-moi, ou envoie une photo : je t’aide à comprendre, résoudre un problème, trouver un produit ou suivre une commande.';
function loadLama(){let h=[];try{h=JSON.parse(localStorage.getItem(lkey())||'[]')}catch(e){}msgs=h.map(x=>({sender_id:x.role==='user'?me.id:0,content:x.content,img:x.img||null,created_at:x.t}));
if(!msgs.length)msgs=[{sender_id:0,content:WEL,created_at:new Date().toISOString()}]}
function shrinkAI(f,max){return new Promise((ok,ko)=>{const im=new Image(),u=URL.createObjectURL(f);im.onload=()=>{const k=Math.min(1,(max||1280)/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.8))};im.onerror=()=>ko(new Error('Image illisible'));im.src=u})}
function thumbOf(d){return new Promise(ok=>{const im=new Image();im.onload=()=>{const k=Math.min(1,160/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.6))};im.onerror=()=>ok(null);im.src=d})}
function speak(t,i){try{const ss=window.speechSynthesis;if(!ss)return toast('Lecture vocale indisponible ici');if(speaking||ss.speaking){ss.cancel();speaking=false;if(i==null)return}
const clean=String(t).replace(/[*_`#>~]/g,'').replace(/https?:\/\/\S+/g,'').replace(/\p{Extended_Pictographic}/gu,'');const u=new SpeechSynthesisUtterance(clean);u.lang='fr-FR';u.rate=1.02;const v=ss.getVoices().find(x=>/^fr/i.test(x.lang));if(v)u.voice=v;u.onend=u.onerror=()=>{speaking=false};speaking=true;ss.speak(u)}catch(e){}}
async function sendLama(text,o){o=o||{};const img=o.image||null;let h=[];try{h=JSON.parse(localStorage.getItem(lkey())||'[]')}catch(e){}
const th0=img?await thumbOf(img):null;h.push({role:'user',content:text||'Regarde cette photo et aide-moi.',img:th0,t:new Date().toISOString()});h=h.slice(-40);try{localStorage.setItem(lkey(),JSON.stringify(h))}catch(e){}
loadLama();msgs.push({sender_id:0,content:img?'Lama regarde la photo…':'Lama écrit…',typing:true,created_at:new Date().toISOString()});stick=true;drawChat();let reply=null;
try{const body={messages:h.slice(-20).map(x=>({role:x.role,content:x.content}))};if(img)body.image=img;
const r=await fetch('/api/assistant/chat',{method:'POST',headers:hdr(),body:JSON.stringify(body)});const d=await r.json();
if(d.success){reply=d.data.reply;h.push({role:'assistant',content:reply,t:new Date().toISOString()});try{localStorage.setItem(lkey(),JSON.stringify(h.slice(-40)))}catch(e){}}else toast(d.message||'Lama est indisponible pour le moment')}catch(e){toast('Connexion indisponible')}
if(cur&&cur.type==='ai'){loadLama();stick=true;drawChat();if(reply&&o.voice)speak(reply)}}
async function lamaVoice(blob){try{toast('Lama t’écoute…');const d=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(blob)});
const r=await(await fetch('/api/assistant/transcribe',{method:'POST',headers:hdr(),body:JSON.stringify({audio:d})})).json();if(!r.success||!r.data||!r.data.text)return toast(r.message||'Je n’ai pas compris, réessaie');
const img=aimgPending;aimgPending=null;$('cbn').hidden=true;sendLama(r.data.text,{voice:true,image:img})}catch(e){toast('Connexion indisponible')}}
/* Ouverture, synchronisation, envoi */
async function openChat(id,name,av,type){if(window.matchMedia&&matchMedia('(min-width:900px)').matches&&document.body.dataset.tab!=='chats')show('chats');
if(window.CX)CX.reset();rpl=null;drawReplyBar();cur={type:type||'dm',id,name,av:av||''};stick=true;$('chat').hidden=false;document.body.style.overflow='hidden';head();if(window.CX)CX.applyTheme();
if(cur.type==='ai'){loadLama();drawChat();return}
const c0=cur;msgs=(await KV.get(mkey()))||[];if(cur!==c0)return;msgs=msgs.concat(pendingFor(cur));drawChat();await syncChat();if(cur&&cur.type==='group'&&window.refreshCallBanner)refreshCallBanner()}
function closeChat(){if(window.CX)CX.reset();$('chat').hidden=true;document.body.style.overflow='';cur=null;load()}
async function syncChat(){if(!cur||cur.type==='ai')return;const c=cur;try{const r=await fetch(c.type==='group'?'/api/groups/'+c.id+'/messages':'/api/messages/'+c.id,{headers:hdr()});if(r.status==401)return logout();if(r.status==404){toast('Groupe introuvable');return closeChat()}
if(!r.ok){setOff(true);return}const dj=(await r.json()).data;if(!Array.isArray(dj))return;const d=dj;if(!cur||cur.type!==c.type||cur.id!==c.id)return;msgs=d.concat(pendingFor(c)).concat(infl.filter(x=>x.k===c.type+':'+c.id));if(window.CX)CX.refreshSearch();drawChat();
KV.set(mkey(c),d.slice(-200))}catch(e){}}
const infl=[];let lt=0;const loadSoon=()=>{clearTimeout(lt);lt=setTimeout(()=>load(),900)};
async function sendMsg(content){if(!cur||!content)return;const c=cur;if(c.type==='ai')return sendLama(content);if(rpl&&typeof content==='string'&&!/^(data:|::|https:\/\/)/.test(content)){content='::re::'+encodeURIComponent(JSON.stringify({n:rpl.n,t:rpl.t}))+'::'+content;rpl=null;drawReplyBar()}const g=c.type==='group',k=c.type+':'+c.id;
const tmp={sender_id:me.id,content,created_at:new Date().toISOString(),sending:true,k};infl.push(tmp);msgs.push(tmp);stick=true;drawChat();
const done=()=>{const i=infl.indexOf(tmp);if(i>-1)infl.splice(i,1)};
try{const r=await fetch(g?'/api/groups/'+c.id+'/messages':'/api/messages',{method:'POST',headers:hdr(),body:JSON.stringify(g?{content}:{receiver_id:c.id,content})});const d=await r.json();done();
if(!d.success){msgs=msgs.filter(x=>x!==tmp);if(cur)drawChat();toast(d.message||'Envoi impossible');return}
const real=d.data||{};if(cur&&cur.type===c.type&&cur.id===c.id){const i=msgs.indexOf(tmp);if(i>-1&&real.id){msgs[i]={sender_id:me.id,content,id:real.id,created_at:real.created_at||tmp.created_at};drawChat();KV.set(mkey(c),msgs.filter(x=>x.id).slice(-200))}else syncChat()}loadSoon()}
catch(e){done();msgs=msgs.filter(x=>x!==tmp);if(content.length<20000){const o=ob();o.push({to:c.id,type:c.type,content,t:new Date().toISOString()});localStorage.setItem('lamello_out',JSON.stringify(o));if(cur&&cur.type===c.type&&cur.id===c.id)msgs.push({sender_id:me.id,content,created_at:new Date().toISOString(),pending:true});stick=true;if(cur)drawChat();toast('Hors ligne : message en attente d’envoi')}else{if(cur)drawChat();toast('Hors ligne : média non envoyé')}}}
/* Messages reçus en direct : on les ajoute tout de suite, sans tout recharger */
let st2=0;const syncSoon=()=>{clearTimeout(st2);st2=setTimeout(()=>{if(cur&&cur.type!=='ai')syncChat()},700)};
function incoming(d){loadSoon();if(!d||!cur||cur.type!=='dm'||d.sender_id!==cur.id)return;if(d.id==null||d.content==null)return syncChat();if(msgs.some(x=>x.id===d.id))return;msgs.push({id:d.id,sender_id:d.sender_id,content:d.content,created_at:d.created_at});stick=true;drawChat();fetch('/api/messages/'+cur.id,{headers:hdr()}).catch(()=>{});syncSoon()}
function incomingG(d){loadSoon();if(!d||!cur||cur.type!=='group'||d.groupId!==cur.id)return;if(d.id==null||d.content==null||!d.sender_id)return syncSoon();if(msgs.some(x=>x.id===d.id))return;msgs.push({id:d.id,sender_id:d.sender_id,senderName:d.senderName||'',content:d.content,created_at:d.created_at});stick=true;drawChat();syncSoon()}
async function flushOut(){const o=ob();if(!o.length||!token)return;const rest=[];for(const m of o){try{const g=m.type==='group';const r=await fetch(g?'/api/groups/'+m.to+'/messages':'/api/messages',{method:'POST',headers:hdr(),body:JSON.stringify(g?{content:m.content}:{receiver_id:m.to,content:m.content})});if(r.status>=500)rest.push(m)}catch(e){rest.push(m)}}localStorage.setItem('lamello_out',JSON.stringify(rest));if(cur)syncChat();load()}
/* Interface */
$('cb').innerHTML=ic('back',24);$('cvid').innerHTML=ic('video',22);$('ccall').innerHTML=ic('phone',22);$('cmore').innerHTML=ic('more',22);$('cinfo').innerHTML=ic('info',22);$('cph').innerHTML=ic('clip',22);$('cem').innerHTML=ic('smile',22);$('cmic').innerHTML=ic('mic',22);$('csd').innerHTML=ic('send',22);
$('csd').onclick=async()=>{const t=$('ct').value.trim();if(cur&&cur.type==='ai'&&aimgPending){const im=aimgPending;aimgPending=null;$('cbn').hidden=true;$('ct').value='';return sendLama(t,{image:im})}if(!t)return;$('ct').value='';await sendMsg(t)};$('ct').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('csd').click()}};
$('cb').onclick=closeChat;$('cph').onclick=()=>$('cfile').click();$('cinfo').onclick=()=>window.groupInfo&&groupInfo();
$('ccall').onclick=()=>cur&&startCall(cur.type,cur.id,'audio',cur.name);$('cvid').onclick=()=>cur&&startCall(cur.type,cur.id,'video',cur.name);
$('cfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{
if(f.type.startsWith('image/')){if(cur&&cur.type==='ai'){aimgPending=await shrinkAI(f,1280);$('cbn').hidden=false;$('cbn').innerHTML=`<div style="display:flex;gap:8px;align-items:center;padding:6px 10px"><img src="${aimgPending}" style="height:48px;border-radius:8px" alt=""><span class="mut" style="flex:1;font-size:13px">Photo prête : écris ou dis ta question</span><button id="cbx" aria-label="Retirer">${ic('close',18)}</button></div>`;$('cbx').onclick=()=>{aimgPending=null;$('cbn').hidden=true};$('ct').focus();return}
try{toast('Envoi de la photo…');const bl=await shrink(f,true);const u=await cloudUp(bl,'image',null,'chat');return sendMsg(u)}catch(x){return sendMsg(await shrink(f))}}
if(f.type.startsWith('video/')){if(f.size>100*1048576)return toast('Vidéo trop lourde (100 Mo maximum). Compresse-la d’abord, puis réessaie');if(await vdur(f)>2700)return toast('Vidéo trop longue (45 minutes maximum)');const u=await cloudUp(f,'video',p=>toast('Envoi '+p+' %'));return sendMsg(u)}
toast('Choisis une photo ou une vidéo')}catch(x){toast(x.message||'Envoi impossible')}};
let canc=false,rtick=0,rbar=null;
function recUI(on){const cf=document.querySelector('.cf');if(rbar){rbar.remove();rbar=null}clearInterval(rtick);cf.classList.toggle('recing',on);if(!on)return;
const t0=Date.now();rbar=document.createElement('div');rbar.className='rcb';rbar.innerHTML=`<button class="rcx" aria-label="Annuler">${ic('trash',22)}</button><span class="rcd"></span><b class="rct">0:00</b><span class="rcs">‹ Glisse pour annuler</span><button class="rcg" aria-label="Envoyer le message vocal">${ic('send',24)}</button>`;cf.appendChild(rbar);
const tt=rbar.querySelector('.rct');rtick=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000);tt.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},250);
rbar.querySelector('.rcx').onclick=()=>{canc=true;rec&&rec.stop()};rbar.querySelector('.rcg').onclick=()=>rec&&rec.stop();
let x0=null;rbar.addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});rbar.addEventListener('touchmove',e=>{if(x0===null)return;const d=x0-e.touches[0].clientX;rbar.style.transform=d>0?`translateX(${-Math.min(d,140)}px)`:'';rbar.style.opacity=d>0?1-Math.min(d,140)/220:1;if(d>110){x0=null;canc=true;rec&&rec.stop()}},{passive:true});rbar.addEventListener('touchend',()=>{x0=null;rbar&&(rbar.style.transform='',rbar.style.opacity='')})}
$('cmic').onclick=async()=>{if(rec)return;if(!window.MediaRecorder||!navigator.mediaDevices)return toast('Micro non pris en charge ici');
try{const st=await navigator.mediaDevices.getUserMedia({audio:true});chunks=[];canc=false;rec=new MediaRecorder(st);rec.ondataavailable=e=>chunks.push(e.data);
rec.onstop=async()=>{st.getTracks().forEach(t=>t.stop());const b=new Blob(chunks,{type:rec.mimeType});rec=null;recUI(false);clearTimeout(rt);if(canc)return toast('Message vocal annulé');if(b.size<800)return;if(b.size>4e6)return toast('Message vocal trop long');
if(cur&&cur.type==='ai')return lamaVoice(b);sendMsg(await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(b)}))};rec.start();recUI(true);rt=setTimeout(()=>rec&&rec.stop(),60000)}catch(e){toast('Micro refusé')}};
const fmt=t=>{t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
const vsync=a=>{const b=a.closest('.vn');if(!b)return;const d=isFinite(a.duration)?a.duration:0;b.querySelector('.vnw').style.setProperty('--p',d?a.currentTime/d:0);b.querySelector('.vnt').textContent=fmt(a.paused&&!a.currentTime?d:a.currentTime);b.classList.toggle('pl',!a.paused);{const bs=b.querySelectorAll('.vnw i'),k=Math.round((d?a.currentTime/d:0)*bs.length);bs.forEach((x,j)=>x.style.opacity=j<k?1:.35)}b.querySelector('.vnp').innerHTML=ic(a.paused?'play':'pause',22)};
document.addEventListener('loadedmetadata',e=>{const a=e.target;if(a.tagName!=='AUDIO')return;if(a.duration===Infinity){a.dataset.fix='1';a.currentTime=1e101}else vsync(a)},true);
document.addEventListener('timeupdate',e=>{const a=e.target;if(a.tagName!=='AUDIO')return;if(a.dataset.fix){delete a.dataset.fix;a.currentTime=0;return}vsync(a)},true);
document.addEventListener('durationchange',e=>{if(e.target.tagName==='AUDIO'&&isFinite(e.target.duration))vsync(e.target)},true);
document.addEventListener('ended',e=>{const a=e.target;if(a.tagName==='AUDIO'){a.currentTime=0;vsync(a)}},true);
document.addEventListener('pause',e=>{if(e.target.tagName==='AUDIO')vsync(e.target)},true);document.addEventListener('play',e=>{if(e.target.tagName==='AUDIO')vsync(e.target)},true);
document.addEventListener('click',e=>{const vp=e.target.closest('[data-vn]');if(vp){e.stopPropagation();const a=vp.closest('.vn').querySelector('audio');document.querySelectorAll('.vn audio').forEach(o=>{if(o!==a)o.pause()});a.paused?a.play().catch(()=>{}):a.pause();return}const vs=e.target.closest('[data-vs]');if(vs){e.stopPropagation();const a=vs.closest('.vn').querySelector('audio'),n=a.playbackRate===1?1.5:a.playbackRate===1.5?2:1;a.playbackRate=n;vs.textContent=n+'×';return}const big=e.target.closest('[data-big]');if(big){e.stopPropagation();return openImg(big.dataset.big)}const sp=e.target.closest('[data-spk]');if(sp){e.stopPropagation();const m=msgs[+sp.dataset.spk];return m&&speak(m.content,+sp.dataset.spk)}const mu=e.target.closest('[data-mu]');if(mu)return openMV(+mu.dataset.mu);const o=e.target.closest('[data-oc]');if(o)return openChat(+o.dataset.oc,o.dataset.n,o.dataset.a||'','dm');const g=e.target.closest('[data-og]');if(g)return openChat(+g.dataset.og,g.dataset.n,g.dataset.a||'','group');if(e.target.closest('[data-lama]'))return openChat(0,'Lama','','ai');const m=e.target.closest('[data-mg]');if(m)openMV(+m.dataset.mg)});

/* Prélecture légère des conversations récentes : elles restent lisibles hors connexion (texte seulement, sans marquer comme lu) */
let pfT=0;
async function prefetchChats(){const n=navigator.connection||{};if(!token||n.saveData||/2g/.test(n.effectiveType||'')||Date.now()-pfT<120000)return;pfT=Date.now();
const items=[];convs.forEach(c=>items.push({type:'dm',id:c.other_user,at:c.last_time}));(groupsList||[]).forEach(g=>items.push({type:'group',id:g.id,at:g.lastTime}));items.sort((a,b)=>new Date(b.at)-new Date(a.at));
for(const it of items.slice(0,10)){if(cur&&cur.type===it.type&&cur.id===it.id)continue;const key=mkey(it),cached=(await KV.get(key))||[];if(cached.length&&new Date(cached[cached.length-1].created_at)>=new Date(it.at))continue;
try{const r=await fetch((it.type==='group'?'/api/groups/'+it.id+'/messages':'/api/messages/'+it.id)+'?lite=1',{headers:hdr()});if(!r.ok)continue;const d=(await r.json()).data||[],by=new Map(cached.map(m=>[m.id,m]));
KV.set(key,d.map(m=>{const o=by.get(m.id);return m.content==='data:media'&&o&&o.content&&o.content!=='data:media'?o:m}).slice(-200))}catch(e){return}}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('ov').hidden)closeSheet();else if(cur&&window.CX&&CX.escape())return;else if(cur)closeChat()}});
