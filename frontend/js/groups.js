/* Groupes de discussion : création, informations, membres */
const names=c=>(c.first_name+' '+(c.last_name||'')).trim();
function pick(list){return list.map(c=>`<label class="row" style="cursor:pointer">${ava(c.id,c.n,c.avatar,40)}<div class="b"><b>${E(c.n)}</b></div><input type="checkbox" value="${c.id}"></label>`).join('')}
const checked=()=>[...document.querySelectorAll('#sh input[type=checkbox]:checked')].map(x=>+x.value);
function newGroup(){const cs=convs.map(c=>({id:c.other_user,n:names(c),avatar:c.avatar}));if(!cs.length)return toast('Écris d’abord à quelqu’un : tu ne peux ajouter que des personnes avec qui tu as déjà discuté');
sheet(`<h2>Nouveau groupe</h2><input id="gn" maxlength="60" placeholder="Nom du groupe" style="margin-top:10px"><div style="max-height:40vh;overflow:auto">${pick(cs)}</div><button class="btn" id="gmk" style="margin-top:10px">Créer le groupe</button>`);
$('gmk').onclick=async()=>{const ids=checked(),name=$('gn').value.trim();if(!name)return toast('Donne un nom au groupe');if(!ids.length)return toast('Choisis au moins une personne');
try{const d=await(await fetch('/api/groups',{method:'POST',headers:hdr(),body:JSON.stringify({name,memberIds:ids})})).json();if(!d.success)throw new Error(d.message||'Création impossible');closeSheet();await load();openChat(d.data.id,name,'','group')}catch(e){toast(e.message)}}}
async function groupInfo(){if(!cur||cur.type!=='group')return;try{drawGI((await(await fetch('/api/groups/'+cur.id,{headers:hdr()})).json()).data)}catch(e){toast('Connexion indisponible')}}
function drawGI(g){const adm=g.myRole==='admin';
sheet(`<h2>${E(g.name)}</h2><p class="mut">${g.members.length} membre(s)</p>${adm?'<div style="display:flex;gap:8px;margin:10px 0"><button class="btn alt" id="gre">Renommer</button><button class="btn alt" id="gad">Ajouter</button></div>':''}
<div>${g.members.map(m=>{const n=((m.firstName||'')+' '+(m.lastName||'')).trim();return `<div class="row">${ava(m.id,n,m.avatar,40)}<div class="b"><b>${E(n)}${m.id===me.id?' (toi)':''}</b><small>${m.role==='admin'?'Administrateur':'Membre'}</small></div>${adm&&m.id!==me.id?`<button data-rm="${m.id}" aria-label="Retirer ${E(n)}">${ic('close',18)}</button>`:''}</div>`}).join('')}</div>
<button class="btn alt" id="glv" style="margin-top:10px;color:#d6452a">Quitter le groupe</button>`);
const call=async(m,u,b)=>{try{const d=await(await fetch(u,{method:m,headers:hdr(),body:b&&JSON.stringify(b)})).json();if(!d.success)throw new Error(d.message||'Action impossible');return true}catch(e){toast(e.message);return false}};
document.querySelectorAll('#sh [data-rm]').forEach(b=>b.onclick=async()=>{if(await call('DELETE','/api/groups/'+g.id+'/members/'+b.dataset.rm)){load();groupInfo()}});
if(adm){$('gre').onclick=async()=>{const n=prompt('Nouveau nom du groupe',g.name);if(n&&n.trim()&&await call('PUT','/api/groups/'+g.id,{name:n.trim()})){cur.name=n.trim();head();load();groupInfo()}};
$('gad').onclick=()=>{const ids=g.members.map(m=>m.id),cs=convs.filter(c=>!ids.includes(c.other_user)).map(c=>({id:c.other_user,n:names(c),avatar:c.avatar}));if(!cs.length)return toast('Aucun autre contact à ajouter');
sheet(`<h2>Ajouter au groupe</h2><div style="max-height:45vh;overflow:auto;margin-top:8px">${pick(cs)}</div><button class="btn" id="gok" style="margin-top:10px">Ajouter</button>`);
$('gok').onclick=async()=>{const sel=checked();if(!sel.length)return toast('Choisis au moins une personne');if(await call('POST','/api/groups/'+g.id+'/members',{userIds:sel})){load();groupInfo()}}}}
$('glv').onclick=async()=>{if(!confirm('Quitter ce groupe ?'))return;if(await call('DELETE','/api/groups/'+g.id+'/members/'+me.id)){closeSheet();closeChat()}}}
