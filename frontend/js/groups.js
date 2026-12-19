/* Groupes de discussion : création, informations, membres */
const names=c=>(c.first_name+' '+(c.last_name||'')).trim();
function pick(list){return list.map(c=>`<label class="row" style="cursor:pointer">${ava(c.id,c.n,c.avatar,40)}<div class="b"><b>${E(c.n)}</b></div><input type="checkbox" value="${c.id}"></label>`).join('')}
const checked=()=>[...document.querySelectorAll('#sh input[type=checkbox]:checked')].map(x=>+x.value);
const cts=()=>{const m=new Map();(window.CT?CT.list:[]).forEach(u=>m.set(u.id,{id:u.id,n:CT.nm(u),avatar:u.avatar}));convs.forEach(c=>{if(!m.has(c.other_user))m.set(c.other_user,{id:c.other_user,n:names(c),avatar:c.avatar})});return[...m.values()].sort((a,b)=>a.n.localeCompare(b.n))};
function newGroup(){const cs=cts();if(!cs.length)return toast('Ajoute d’abord des contacts avec leur numéro ou ton lien d’invitation');
sheet(`<h2>Nouveau groupe</h2><input id="gn" maxlength="60" placeholder="Nom du groupe" style="margin-top:10px"><div style="max-height:40vh;overflow:auto">${pick(cs)}</div><button class="btn" id="gmk" style="margin-top:10px">Créer le groupe</button>`);
$('gmk').onclick=async()=>{const ids=checked(),name=$('gn').value.trim();if(!name)return toast('Donne un nom au groupe');if(!ids.length)return toast('Choisis au moins une personne');
try{const d=await(await fetch('/api/groups',{method:'POST',headers:hdr(),body:JSON.stringify({name,memberIds:ids})})).json();if(!d.success)throw new Error(d.message||'Création impossible');closeSheet();await load();openChat(d.data.id,name,'','group')}catch(e){toast(e.message)}}}
async function groupInfo(){if(!cur||cur.type!=='group')return;try{drawGI((await(await fetch('/api/groups/'+cur.id,{headers:hdr()})).json()).data)}catch(e){toast('Connexion indisponible')}}
function drawGI(g){const adm=g.myRole==='admin';
sheet(`<div style="display:grid;justify-items:center;gap:6px;margin-top:6px">${g.avatar?`<img class="ava" style="width:84px;height:84px" src="${E(th(g.avatar,300))}" alt="">`:`<span class="ava" style="width:84px;height:84px;background:var(--grad)">${ic('users',40)}</span>`}${adm?'<button class="lnk" id="gph">Changer la photo du groupe</button><input type="file" id="gpf" accept="image/*" hidden>':''}</div><h2 style="text-align:center">${E(g.name)}</h2><p class="mut" style="text-align:center">${g.members.length} membre(s)</p>${adm?'<div style="display:flex;gap:8px;margin:10px 0"><button class="btn alt" id="gre">Renommer</button><button class="btn alt" id="gad">Ajouter</button></div>':''}
<div>${g.members.map(m=>{const n=((m.firstName||'')+' '+(m.lastName||'')).trim();return `<div class="row">${ava(m.id,n,m.avatar,40)}<div class="b"><b>${E(n)}${m.id===me.id?' (toi)':''}</b><small>${m.role==='admin'?'Administrateur':'Membre'}</small></div>${adm&&m.id!==me.id?`<button data-rm="${m.id}" aria-label="Retirer ${E(n)}">${ic('close',18)}</button>`:''}</div>`}).join('')}</div>
${adm?inviteBlock(g):''}<button class="btn alt" id="glv" style="margin-top:10px;color:#d6452a">Quitter le groupe</button>`);
const call=async(m,u,b)=>{try{const d=await(await fetch(u,{method:m,headers:hdr(),body:b&&JSON.stringify(b)})).json();if(!d.success)throw new Error(d.message||'Action impossible');return true}catch(e){toast(e.message);return false}};
document.querySelectorAll('#sh [data-rm]').forEach(b=>b.onclick=async()=>{if(await call('DELETE','/api/groups/'+g.id+'/members/'+b.dataset.rm)){load();groupInfo()}});
if(adm){$('gph').onclick=()=>$('gpf').click();$('gpf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{toast('Envoi de la photo…');const bl=await shrink(f,true);const u=await cloudUp(bl,'image',null,'avatar');if(await call('PUT','/api/groups/'+g.id+'/avatar',{url:u})){if(cur&&cur.type==='group'&&cur.id===g.id){cur.av=u;head()}load();groupInfo()}}catch(x){toast(x.message||'Envoi impossible')}};
$('gre').onclick=async()=>{const n=prompt('Nouveau nom du groupe',g.name);if(n&&n.trim()&&await call('PUT','/api/groups/'+g.id,{name:n.trim()})){cur.name=n.trim();head();load();groupInfo()}};
$('gad').onclick=()=>{const ids=g.members.map(m=>m.id),cs=cts().filter(c=>!ids.includes(c.id));if(!cs.length)return toast('Aucun autre contact à ajouter');
sheet(`<h2>Ajouter au groupe</h2><div style="max-height:45vh;overflow:auto;margin-top:8px">${pick(cs)}</div><button class="btn" id="gok" style="margin-top:10px">Ajouter</button>`);
$('gok').onclick=async()=>{const sel=checked();if(!sel.length)return toast('Choisis au moins une personne');if(await call('POST','/api/groups/'+g.id+'/members',{userIds:sel})){load();groupInfo()}}}}
$('glv').onclick=async()=>{if(!confirm('Quitter ce groupe ?'))return;if(await call('DELETE','/api/groups/'+g.id+'/members/'+me.id)){closeSheet();closeChat()}};
if(adm)inviteHandlers(g)}
/* Lien d'invitation (administrateurs) : la personne qui l'ouvre crée son compte puis arrive directement dans le groupe */
const glink=g=>location.origin+'/?g='+g.inviteCode;
function inviteBlock(g){return g.inviteCode?`<h3>Lien d’invitation</h3><div class="grp"><div class="item" style="word-break:break-all;font-size:14px">${E(glink(g))}</div></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn" id="gil">Partager</button><button class="btn alt" id="gic">Copier</button><button class="btn alt" id="gir">Nouveau lien</button><button class="btn alt" id="gix">Désactiver</button></div>
<p class="mut" style="font-size:12px;margin:8px 2px 0">« Nouveau lien » ou « Désactiver » rend l’ancien lien inutilisable.</p>`
:`<h3>Lien d’invitation</h3><button class="btn alt" id="gin">${ic('link',18)} Créer un lien d’invitation</button><p class="mut" style="font-size:12px;margin:8px 2px 0">Les personnes qui ouvrent le lien créent leur compte, puis arrivent directement dans le groupe.</p>`}
function inviteHandlers(g){const api=async(m,b)=>{try{const d=await(await fetch('/api/groups/'+g.id+'/invite-link',{method:m,headers:hdr(),body:b&&JSON.stringify(b)})).json();if(!d.success)throw new Error(d.message||'Action impossible');return d}catch(e){toast(e.message||'Connexion indisponible');return null}};
if($('gin'))$('gin').onclick=async()=>{if(await api('POST',{}))groupInfo()};
if($('gil'))$('gil').onclick=()=>shareSheet({title:'Inviter dans le groupe',hint:'Toute personne qui ouvre ce lien peut rejoindre « '+g.name+' ».',text:'Rejoins le groupe « '+g.name+' » sur Lifetime',url:glink(g)});
if($('gic'))$('gic').onclick=()=>navigator.clipboard?navigator.clipboard.writeText(glink(g)).then(()=>toast('Lien copié')):toast('Copie indisponible ici');
if($('gir'))$('gir').onclick=async()=>{if(!confirm('Créer un nouveau lien ? L’ancien ne fonctionnera plus.'))return;if(await api('POST',{reset:true})){toast('Nouveau lien créé');groupInfo()}};
if($('gix'))$('gix').onclick=async()=>{if(!confirm('Désactiver le lien ? Plus personne ne pourra rejoindre avec.'))return;if(await api('DELETE')){toast('Lien désactivé');groupInfo()}}}
