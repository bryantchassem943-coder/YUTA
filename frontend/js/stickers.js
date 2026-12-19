/* Emojis et stickers : panneau de choix (conversations, réponses aux moments), stickers Lamello dessinés en SVG,
   stickers personnels créés depuis une photo. Les emojis sont du contenu choisi par les gens ; l'interface, elle, reste en icônes SVG. */
const ST=(()=>{
const EMO=[
['Smileys','😀','😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 👽 👾 🤖'],
['Gestes','🙌','👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 👏 🙌 👐 🤲 💪 ✍️ 🤳 💅 🙋 🙆 🙅 🤷 🤦 🙇 💁 👀 👅 👄 🧠 👂 👃'],
['Cœurs et symboles','❤️','❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💋 💯 💢 💥 💫 💦 💨 💬 💭 🔥 ✨ ⭐ 🌟 💤 🎉 🎊 🎈 🎁 🏆 🥇 🥈 🥉 ✅ ❌ ❓ ❗ ‼️ ⚠️ 🚫 ➕ ➖ ➡️ ⬅️ ⬆️ ⬇️ 🔔 🔕 🔒 🔓 💡 📌 📍'],
['Animaux et nature','🐶','🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🐢 🐍 🦎 🐙 🦑 🦀 🐠 🐟 🐬 🐳 🦈 🐊 🐘 🦒 🦓 🦍 🐪 🐫 🌵 🌴 🌳 🌲 🌱 🍀 🌿 🍃 🌺 🌸 🌼 🌻 🌹 🌷 ☀️ ⛅ 🌧️ ⛈️ 🌈 ❄️ 🌙 🌍 🌊'],
['Nourriture','🍔','🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🍆 🥔 🥕 🌽 🌶️ 🥒 🍞 🥐 🥖 🧀 🥚 🍳 🥞 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🌮 🌯 🥗 🍝 🍜 🍲 🍛 🍣 🍱 🍤 🍙 🍚 🍢 🍡 🍦 🍧 🍨 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 ☕ 🍵 🥤 🍺 🍻 🥂 🍷 🍹 🍾 🥛 🍼'],
['Activités','⚽','⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🥋 ⛳ 🎣 🎿 🏂 🏋️ 🤸 🏊 🚴 🧘 🎮 🕹️ 🎲 🎯 🎳 🎰 🧩 🎨 🎬 🎤 🎧 🎼 🎹 🥁 🎷 🎺 🎸 🎻 📚'],
['Voyage et objets','🚗','🚗 🚕 🚌 🚓 🚑 🚒 🚚 🚜 🏍️ 🚲 🛵 ✈️ 🚀 🚁 ⛵ 🚢 🏠 🏡 🏢 🏥 🏦 🏫 ⛪ 🕌 🏖️ ⛰️ 🌋 📱 💻 ⌨️ 🖥️ 📷 📹 📺 📻 ⏰ ⌚ 🔋 🔌 💰 💵 💳 🛒 🛍️ 📦 📩 ✉️ 📝 📅 🔑 🔨 🔧 🧰 🧲 🔭 💊 🩺 🕯️ 🚿 🛏️ 👕 👗 👟 👑 💍 🎒 🌂 ☂️']
].map(c=>({name:c[0],icon:c[1],list:c[2].split(' ')}));
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'')||d}catch(e){return d}},lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const uid=()=>typeof me!=='undefined'&&me?me.id:0,RK=()=>'lamello_rec_e_'+uid(),SK_=()=>'lamello_rec_s_'+uid();
const recent=(key,v,max)=>{const l=lsGet(key,[]).filter(x=>x!==v);l.unshift(v);lsSet(key,l.slice(0,max))};

/* ---- Stickers Lamello : visages dessinés en SVG (aucune image à télécharger) ---- */
const PACK=[
['bravo','Bravo','#FFC83D','happy','grin','star'],['merci','Merci','#FF8A5B','happy','smile','heart'],['salut','Salut','#4DB6E2','dot','grin','wave'],
['ok','D’accord','#7BC96F','dot','smile','ok'],['mdr','Mdr','#FFC83D','closed','laugh','tear'],['love','Je t’aime','#FF6B81','heart','smile','heart'],
['bisou','Bisou','#FF8FAB','wink','kiss','heart'],['chaud','Trop chaud','#FF7043','dot','open','sweat'],['triste','Triste','#7FA7E8','dot','sad','tear'],
['colere','Colère','#E5533D','angry','flat','anger'],['ouf','Ouf','#9CCC65','closed','smile','sweat'],['waouh','Waouh','#B388FF','wide','o','spark'],
['nuit','Bonne nuit','#5C6BC0','closed','smile','zzz'],['bonjour','Bonjour','#FFB74D','happy','grin','sun'],['fete','Félicitations','#F06292','happy','grin','conf'],
['courage','Courage','#26A69A','dot','smile','star'],['top','Top','#42A5F5','happy','grin','thumb'],['desole','Désolé','#B0BEC5','dot','sad','sweat'],
['quoi','Quoi ?','#FFD54F','dot','flat','qm'],['non','Non','#EF5350','dot','flat','x'],['oui','Oui','#66BB6A','happy','smile','check'],
['fatigue','Fatigué','#90A4AE','closed','flat','zzz'],['bientot','À bientôt','#29B6F6','wink','smile','wave'],['cool','Cool','#26C6DA','shades','smile','spark'],
['peur','Peur','#AED581','wide','open','sweat'],['pleure','Je pleure','#64B5F6','closed','open','tear2'],['hmm','Hmm','#FFCA28','dot','flat','think'],['fier','Fier','#FF8A65','happy','smile','star']
].map(a=>({id:a[0],label:a[1],bg:a[2],eyes:a[3],mouth:a[4],extra:a[5]}));
const D='#2B1B17',heart=(x,y,s,c)=>`<path transform="translate(${x} ${y}) scale(${s})" fill="${c||'#E5334F'}" d="M0 9C-9 2-9-8-3-8 0-8 0-5 0-4 0-5 0-8 3-8 9-8 9 2 0 9z"/>`;
const EYES={
dot:`<circle cx="64" cy="62" r="5.5" fill="${D}"/><circle cx="96" cy="62" r="5.5" fill="${D}"/>`,
happy:`<path d="M57 65q7-11 14 0M89 65q7-11 14 0" fill="none" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
closed:`<path d="M57 60q7 8 14 0M89 60q7 8 14 0" fill="none" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
wide:`<circle cx="64" cy="62" r="9" fill="#fff"/><circle cx="96" cy="62" r="9" fill="#fff"/><circle cx="64" cy="62" r="4.5" fill="${D}"/><circle cx="96" cy="62" r="4.5" fill="${D}"/>`,
heart:heart(64,62,.95)+heart(96,62,.95),
wink:`<circle cx="64" cy="62" r="5.5" fill="${D}"/><path d="M89 65q7-11 14 0" fill="none" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
angry:`<circle cx="64" cy="64" r="5" fill="${D}"/><circle cx="96" cy="64" r="5" fill="${D}"/><path d="M54 50l20 8M106 50l-20 8" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
shades:`<path d="M50 54h26v16a6 6 0 0 1-6 6H56a6 6 0 0 1-6-6zM84 54h26v16a6 6 0 0 1-6 6H90a6 6 0 0 1-6-6zM76 58h8" fill="${D}" stroke="${D}" stroke-width="3" stroke-linejoin="round"/>`
};
const MOUTH={
smile:`<path d="M65 84q15 15 30 0" fill="none" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
grin:`<path d="M62 80h36q0 22-18 22t-18-22z" fill="#7A2E2E"/><path d="M65 80h30q-1 6-15 6t-15-6z" fill="#fff"/>`,
laugh:`<path d="M60 78h40q0 26-20 26t-20-26z" fill="#7A2E2E"/><path d="M70 96q10-8 20 0" fill="#FF8FA0"/>`,
open:`<ellipse cx="80" cy="92" rx="9" ry="11" fill="#7A2E2E"/>`,
o:`<ellipse cx="80" cy="92" rx="6" ry="8" fill="#7A2E2E"/>`,
sad:`<path d="M65 98q15-15 30 0" fill="none" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
flat:`<path d="M68 92h24" stroke="${D}" stroke-width="4.5" stroke-linecap="round"/>`,
kiss:`<ellipse cx="84" cy="91" rx="6" ry="5" fill="#E5334F"/>`
};
const drop=(x,y,c)=>`<path d="M${x} ${y}q-7 10 0 14 7-4 0-14z" fill="${c||'#4FC3F7'}"/>`;
const EXTRA={
tear:drop(104,76),tear2:drop(56,76)+drop(104,76),sweat:drop(112,40),
heart:heart(122,32,1.2),star:'<path d="M122 20l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#fff" stroke="#E0A100" stroke-width="2" stroke-linejoin="round"/>',
spark:'<path d="M124 22l3.5 9 9 3.5-9 3.5-3.5 9-3.5-9-9-3.5 9-3.5z" fill="#fff"/><path d="M38 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff"/>',
zzz:'<text x="104" y="40" font-size="22" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">z</text><text x="118" y="26" font-size="28" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">Z</text>',
sun:'<circle cx="128" cy="28" r="11" fill="#FFE066"/><path d="M128 8v6M128 42v6M108 28h6M142 28h6M114 14l4 4M138 38l4 4M142 14l-4 4M118 38l-4 4" stroke="#FFE066" stroke-width="3.5" stroke-linecap="round"/>',
conf:'<rect x="24" y="22" width="9" height="5" rx="1" fill="#fff" transform="rotate(-25 28 24)"/><rect x="120" y="22" width="9" height="5" rx="1" fill="#FFE066" transform="rotate(30 124 24)"/><circle cx="36" cy="54" r="4" fill="#4DD0E1"/><circle cx="128" cy="52" r="4" fill="#fff"/><rect x="132" y="70" width="8" height="4" rx="1" fill="#B2FF59" transform="rotate(-20 136 72)"/>',
wave:'<path d="M126 36q9 7 0 15M135 31q14 12 0 25" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>',
anger:'<path d="M108 32q6 0 6-6M124 32q-6 0-6-6M108 40q6 0 6 6M124 40q-6 0-6 6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
qm:'<text x="106" y="46" font-size="40" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">?</text>',
x:'<circle cx="126" cy="34" r="14" fill="#fff"/><path d="M119 27l14 14M133 27l-14 14" stroke="#E53935" stroke-width="5" stroke-linecap="round"/>',
check:'<circle cx="126" cy="34" r="14" fill="#fff"/><path d="M119 34l5 6 10-12" fill="none" stroke="#2E9E4F" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
ok:'<circle cx="126" cy="34" r="14" fill="#fff"/><path d="M119 34l5 6 10-12" fill="none" stroke="#2E9E4F" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
thumb:'<g transform="translate(106 12) scale(1.3)" fill="#fff" stroke="#1B6FC0" stroke-width="1.8" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.3a2 2 0 0 0 2-1.7l1.4-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></g>',
think:'<circle cx="112" cy="40" r="4" fill="#fff"/><circle cx="123" cy="30" r="5.5" fill="#fff"/><circle cx="137" cy="20" r="7" fill="#fff"/>'
};
const blush=b=>b?'<ellipse cx="50" cy="82" rx="8" ry="5" fill="#FF6B81" opacity=".35"/><ellipse cx="110" cy="82" rx="8" ry="5" fill="#FF6B81" opacity=".35"/>':'';
function svg(id,size){const d=PACK.find(x=>x.id===id);if(!d)return'';const s=size||120;
return `<svg class="stk" viewBox="0 0 160 160" width="${s}" height="${s}" role="img" aria-label="${E(d.label)}"><circle cx="80" cy="68" r="62" fill="#fff"/><circle cx="80" cy="68" r="56" fill="${d.bg}"/>${blush(d.extra==='heart'||d.mouth==='kiss')}${EYES[d.eyes]||''}${MOUTH[d.mouth]||''}${EXTRA[d.extra]||''}<rect x="22" y="128" width="116" height="26" rx="13" fill="#fff"/><text x="80" y="146.5" text-anchor="middle" font-size="15" font-weight="800" fill="${D}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">${E(d.label)}</text></svg>`}
const PRE='::sticker::',CUSTOM=/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/[A-Za-z0-9_\-.\/,%]+$/;
const isSticker=c=>typeof c==='string'&&c.startsWith(PRE);
/* HTML d'un sticker reçu dans un message ('' si invalide) */
function render(c,size){if(!isSticker(c))return'';const v=c.slice(PRE.length);size=size||150;
if(v.startsWith('lamello:'))return svg(v.slice(8),size)||`<span class="mut">Sticker</span>`;
if(CUSTOM.test(v))return `<img class="stk" width="${size}" height="${size}" src="${E(th(v,size*2))}" alt="Sticker" loading="lazy">`;return`<span class="mut">Sticker</span>`}

/* ---- Mes stickers (créés depuis une photo) ---- */
let mine=[],mineLoaded=false;const subs=new Set();
async function loadMine(force){if(mineLoaded&&!force)return mine;const key='u'+me.id+'/stickers';
try{const r=await fetch('/api/stickers/mine',{headers:hdr()});if(!r.ok)throw 0;mine=(await r.json()).data||[];KV.set(key,mine);mineLoaded=true}catch(e){if(!mineLoaded)mine=(await KV.get(key))||[]}
subs.forEach(f=>f());return mine}
async function addUrl(url){const r=await(await fetch('/api/stickers',{method:'POST',headers:hdr(),body:JSON.stringify({url})})).json();if(!r.success)throw new Error(r.message||'Sticker refusé');mineLoaded=false;await loadMine(true);return r.data}
function toSquare(f){return new Promise((ok,ko)=>{const im=new Image();im.onload=()=>{const S=512,pad=20,k=Math.min((S-pad*2)/im.width,(S-pad*2)/im.height),w=im.width*k,h=im.height*k,c=document.createElement('canvas');c.width=c.height=S;c.getContext('2d').drawImage(im,(S-w)/2,(S-h)/2,w,h);URL.revokeObjectURL(im.src);c.toBlob(b=>b?ok(b):ko(new Error('Image illisible')),'image/png')};im.onerror=()=>ko(new Error('Image illisible'));im.src=URL.createObjectURL(f)})}
function create(after){let inp=document.getElementById('stfile');if(!inp){document.body.insertAdjacentHTML('beforeend','<input id="stfile" type="file" accept="image/*" hidden>');inp=document.getElementById('stfile')}
inp.onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!f.type.startsWith('image/'))return toast('Choisis une image');
try{const blob=await toSquare(f),u=URL.createObjectURL(blob);
sheet(`<h2>Nouveau sticker</h2><p class="mut" style="margin:6px 0 10px">Ton image devient un sticker que tu peux envoyer dans toutes tes discussions.</p><div class="stprev"><img src="${u}" alt=""></div><button class="btn" id="stok" style="margin-top:12px">Ajouter à mes stickers</button><button class="btn alt" style="margin-top:8px" id="stno">Annuler</button>`);
$('stno').onclick=closeSheet;
$('stok').onclick=async()=>{const b=$('stok');b.disabled=true;try{b.textContent='Envoi…';const url=await cloudUp(blob,'image',p=>{b.textContent='Envoi '+p+' %'},'sticker');const s=await addUrl(url);closeSheet();toast('Sticker ajouté');if(after)after(PRE+s.url)}catch(x){toast(x.message||'Envoi impossible');b.disabled=false;b.textContent='Ajouter à mes stickers'}}}catch(x){toast(x.message||'Image illisible')}};inp.click()}

/* ---- Panneau emoji / stickers ----
   opts : { emoji(e), sticker(contenu), emojiOnly } ; renvoie l'élément à insérer dans la page */
function panel(opts){const el=document.createElement('div');el.className='spn';let tab=opts.emojiOnly?'e':(lsGet('lamello_pn_tab','e')),cat=-1;
const tabs=opts.emojiOnly?'':`<div class="spt"><button data-t="e">Emoji</button><button data-t="s">Stickers</button></div>`;
el.innerHTML=tabs+'<div class="spb"></div>';const body=el.querySelector('.spb');
const draw=()=>{[...el.querySelectorAll('.spt button')].forEach(b=>b.classList.toggle('on',b.dataset.t===tab));tab==='e'?drawE():drawS()};
function drawE(){const rec=lsGet(RK(),[]);if(cat<0)cat=rec.length?-1:0;const c=cat<0?{list:rec}:EMO[cat];
body.innerHTML=`<div class="scat"><button data-c="-1" class="${cat<0?'on':''}" aria-label="Récents">${ic('clock',20)}</button>${EMO.map((x,i)=>`<button data-c="${i}" class="${cat===i?'on':''}" aria-label="${E(x.name)}">${x.icon}</button>`).join('')}</div>
<div class="sgr">${c.list.length?c.list.map(e=>`<button data-e="${E(e)}">${e}</button>`).join(''):'<p class="mut" style="grid-column:1/-1;text-align:center;padding:20px 10px">Tes emojis récents apparaîtront ici</p>'}</div>`}
function drawS(){const rec=lsGet(SK_(),[]).filter(c=>c.startsWith(PRE+'lamello:')||CUSTOM.test(c.slice(PRE.length))).slice(0,12);
const tile=c=>`<button class="sgt" data-s="${E(c)}">${render(c,86)}</button>`;
body.innerHTML=`<div class="sgs">${rec.length?`<h4>Récents</h4><div class="sgg">${rec.map(tile).join('')}</div>`:''}
<h4>Mes stickers</h4><div class="sgg"><button class="sgt sadd" data-new="1">${ic('plus',26)}<small>Créer</small></button>${mine.map(s=>`<button class="sgt" data-s="${E(PRE+s.url)}" data-sid="${s.id}">${render(PRE+s.url,86)}</button>`).join('')}</div>
<h4>Lamello</h4><div class="sgg">${PACK.map(d=>tile(PRE+'lamello:'+d.id)).join('')}</div></div>`}
const sub=()=>{if(tab==='s'&&el.isConnected)drawS()};subs.add(sub);
el.onclick=e=>{const t=e.target.closest('[data-t]');if(t){tab=t.dataset.t;lsSet('lamello_pn_tab',tab);if(tab==='s')loadMine();draw();return}
const c=e.target.closest('[data-c]');if(c){cat=+c.dataset.c;drawE();return}
const em=e.target.closest('[data-e]');if(em){recent(RK(),em.dataset.e,24);opts.emoji&&opts.emoji(em.dataset.e);return}
if(e.target.closest('[data-new]'))return create(c2=>{opts.sticker&&opts.sticker(c2)});
const s=e.target.closest('[data-s]');if(s){recent(SK_(),s.dataset.s,24);opts.sticker&&opts.sticker(s.dataset.s)}};
/* appui long ou clic droit sur un sticker personnel : le supprimer */
el.oncontextmenu=e=>{const s=e.target.closest('[data-sid]');if(!s)return;e.preventDefault();delMine(+s.dataset.sid)};
let lp;el.addEventListener('touchstart',e=>{const s=e.target.closest('[data-sid]');if(!s)return;lp=setTimeout(()=>{lp=0;delMine(+s.dataset.sid)},600)},{passive:true});['touchend','touchmove','touchcancel'].forEach(n=>el.addEventListener(n,()=>clearTimeout(lp),{passive:true}));
if(tab==='s')loadMine();draw();return el}
async function delMine(id){if(!confirm('Supprimer ce sticker de ta collection ?'))return;try{const r=await(await fetch('/api/stickers/'+id,{method:'DELETE',headers:hdr()})).json();if(!r.success)throw new Error(r.message);mine=mine.filter(s=>s.id!==id);subs.forEach(f=>f());toast('Sticker supprimé')}catch(e){toast(e.message||'Suppression impossible')}}
/* Choix d'un emoji dans une fenêtre (réactions) */
function pickEmoji(cb){sheet('<h2>Choisir un emoji</h2><div id="stpk" style="margin-top:8px"></div>');$('stpk').appendChild(panel({emojiOnly:true,emoji:e=>{closeSheet();cb(e)}}))}
const QUICK=['👍','❤️','😂','😮','😢','🙏'];
return{EMO,PACK,QUICK,svg,render,isSticker,panel,create,pickEmoji,loadMine,addUrl,PRE,CUSTOM,get mine(){return mine}}})();
window.ST=ST;
