/* Mémoire locale durable (IndexedDB, repli localStorage) : conversations, messages et statuts restent lisibles sans connexion */
const KV=(()=>{let dbp=null;
const open=()=>dbp||(dbp=new Promise((ok,ko)=>{if(typeof indexedDB==='undefined')return ko(new Error('indexedDB indisponible'));const r=indexedDB.open('lamello',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}));
const ls=k=>'lamello_kv_'+k,tx=async(mode,fn)=>{const db=await open();return new Promise((ok,ko)=>{const t=db.transaction('kv',mode),r=fn(t.objectStore('kv'));t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>ko(t.error)})};
return{
async get(k){try{return await tx('readonly',s=>s.get(k))}catch(e){try{const v=localStorage.getItem(ls(k));return v?JSON.parse(v):undefined}catch(x){return undefined}}},
async set(k,v){try{await tx('readwrite',s=>s.put(v,k))}catch(e){try{localStorage.setItem(ls(k),JSON.stringify(v))}catch(x){}}},
async clear(prefix){try{const db=await open();await new Promise((ok,ko)=>{const t=db.transaction('kv','readwrite'),s=t.objectStore('kv'),q=s.openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(String(c.key).startsWith(prefix))c.delete();c.continue()}};t.oncomplete=ok;t.onerror=()=>ko(t.error)})}catch(e){}
try{Object.keys(localStorage).filter(k=>k.startsWith(ls(prefix))).forEach(k=>localStorage.removeItem(k))}catch(e){}}}})();
// Demande au navigateur de ne pas effacer ces données quand l'espace manque
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch(e){}
