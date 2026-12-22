/* Appels audio et vidéo (WebRTC maillé : le serveur ne transmet que la signalisation) */
let csock=null,callS=null,localS=null,ringS=null,ringTm=null,actx=null;
const callAsk=(ev,p)=>new Promise(r=>{if(!csock||!csock.connected)return r({error:'Connexion indisponible'});csock.emit(ev,p,r)});
function initCalls(s){csock=s;
s.on('call:incoming',d=>ring(d));
s.on('call:peer-joined',d=>{if(callS&&d.callId===callS.id)makePeer(d.user,false)});
s.on('call:signal',d=>{if(callS&&d.callId===callS.id)onSignal(d.from,d.data)});
s.on('call:peer-left',d=>{if(callS&&d.callId===callS.id)dropPeer(d.userId)});
s.on('call:ended',d=>{if(ringS&&ringS.callId===d.callId)hideRing();if(callS&&callS.id===d.callId){endLocal();toast(d.status==='missed'?'Pas de réponse':d.status==='declined'?'Appel refusé':'Appel terminé')}if(window.refreshCallBanner)refreshCallBanner()})}
async function getMedia(mode){if(!navigator.mediaDevices||!window.RTCPeerConnection){toast('Les appels ne sont pas pris en charge sur ce navigateur');return false}
try{localS=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:mode==='video'?{facingMode:'user',width:{ideal:640},height:{ideal:360},frameRate:{ideal:15}}:false});return true}
catch(e){if(mode==='video'){try{localS=await navigator.mediaDevices.getUserMedia({audio:true});toast('Caméra indisponible : appel en audio seulement');return true}catch(x){}}toast('Micro refusé : autorise le micro pour appeler');return false}}
function stopLocal(){if(localS){localS.getTracks().forEach(t=>t.stop());localS=null}}
async function startCall(t,id,mode,title){if(callS||ringS)return toast('Un appel est déjà en cours');if(!(await getMedia(mode)))return;
const r=await callAsk('call:start',t==='group'?{type:'group',groupId:id,mode}:{type:'dm',userId:id,mode});if(r.error){stopLocal();return toast(r.error)}enter(r,title)}
async function joinActive(a,title){if(callS)return;if(!(await getMedia(a.mode)))return;const r=await callAsk('call:join',{callId:a.callId});if(r.error){stopLocal();return toast(r.error)}enter(r,title||'Appel de groupe')}
function enter(r,title){clearCallNotif();callS={id:r.callId,mode:r.mode,ice:r.ice,peers:new Map(),t0:0,timer:null,muted:false,camOff:false,facing:'user'};
document.body.insertAdjacentHTML('beforeend',`<div id="call"><div class="ctop"><b>${E(title||'Appel')}</b><br><span id="ctm">Appel en cours…</span><small id="cdbg" style="display:block;opacity:.55;font-size:11px;margin-top:4px"></small></div><div id="cg"></div><video id="lv" muted autoplay playsinline></video>
<div class="cbar"><button id="cmu" aria-label="Micro">${ic('mic',24)}</button><button id="ccm" aria-label="Caméra">${ic('video',24)}</button><button id="cfl" aria-label="Changer de caméra">${ic('flip',24)}</button><button id="chg" class="hang" aria-label="Raccrocher"><span style="display:inline-block;transform:rotate(135deg)">${ic('phone',26)}</span></button></div></div>`);
const hasV=localS.getVideoTracks().length>0;$('lv').srcObject=localS;$('lv').hidden=!hasV;$('ccm').hidden=$('cfl').hidden=!hasV;
$('cmu').onclick=()=>{callS.muted=!callS.muted;localS.getAudioTracks().forEach(t=>t.enabled=!callS.muted);$('cmu').innerHTML=ic(callS.muted?'micoff':'mic',24)};
$('ccm').onclick=()=>{callS.camOff=!callS.camOff;localS.getVideoTracks().forEach(t=>t.enabled=!callS.camOff);$('ccm').innerHTML=ic(callS.camOff?'videooff':'video',24)};
$('cfl').onclick=flipCam;$('chg').onclick=hangUp;
r.peers.forEach(u=>makePeer(u,true));if(!r.peers.length)$('ctm').textContent='Appel en cours…'}
function addTile(p){const d=document.createElement('div');d.className='tile';d.id='tl'+p.u.id;d.innerHTML=`<video autoplay playsinline></video>${ava(p.u.id,p.u.name,p.u.avatar,72)}<span class="tn">${E(p.u.name)}</span>`;$('cg').appendChild(d);p.el=d}
function makePeer(u,offer){if(!callS)return;if(callS.peers.has(u.id))dropPeer(u.id);
const pc=new RTCPeerConnection({iceServers:callS.ice}),p={u,pc,pend:[],el:null,cand:{host:0,srflx:0,relay:0}};callS.peers.set(u.id,p);addTile(p);
const hasTurn=(callS.ice||[]).some(x=>[].concat(x.urls).some(y=>/^turns?:/.test(y)));
{const st=$('ctm');if(st&&!callS.t0)st.textContent='Connexion audio…'}
setTimeout(()=>{if(callS&&!callS.t0&&callS.peers.get(u.id)===p){const d=$('cdbg');if(d)d.textContent='Pas de son : TURN '+(hasTurn?'oui':'NON')+' · relais '+p.cand.relay+' · ice '+pc.iceConnectionState}},12000);
localS.getTracks().forEach(t=>pc.addTrack(t,localS));
pc.onicecandidate=e=>{if(e.candidate){const t=e.candidate.type;if(t&&p.cand[t]!==undefined)p.cand[t]++}if(e.candidate)sig(u.id,{type:'candidate',candidate:e.candidate.toJSON?e.candidate.toJSON():e.candidate})};
pc.ontrack=e=>{const v=p.el&&p.el.querySelector('video');if(!v)return;v.srcObject=e.streams[0];v.play().catch(()=>{});p.el.classList.toggle('hasv',e.streams[0].getVideoTracks().length>0)};
pc.onconnectionstatechange=()=>{const s=pc.connectionState;if(s==='connected'){startTimer();capBitrate(pc);const d=$('cdbg');if(d)d.textContent=''}if(s==='failed')toast('Connexion impossible avec '+u.name+' : un serveur TURN est probablement nécessaire')};
if(offer)pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>sig(u.id,{type:'offer',sdp:pc.localDescription.sdp})).catch(()=>toast('Échec de l’appel'))}
function capBitrate(pc){try{const s=pc.getSenders().find(x=>x.track&&x.track.kind==='video');if(!s)return;const q=s.getParameters();if(!q.encodings||!q.encodings.length)q.encodings=[{}];q.encodings[0].maxBitrate=callS&&callS.peers.size>1?250000:450000;s.setParameters(q).catch(()=>{})}catch(e){}}
const sig=(to,data)=>callS&&callAsk('call:signal',{callId:callS.id,to,data});
async function onSignal(from,d){if(!callS)return;let p=callS.peers.get(from);if(!p){makePeer({id:from,name:'Participant'},false);p=callS.peers.get(from)}const pc=p.pc;
try{if(d.type==='offer'){await pc.setRemoteDescription({type:'offer',sdp:d.sdp});await flush(p);await pc.setLocalDescription(await pc.createAnswer());sig(from,{type:'answer',sdp:pc.localDescription.sdp})}
else if(d.type==='answer'){await pc.setRemoteDescription({type:'answer',sdp:d.sdp});await flush(p)}
else if(d.type==='candidate'){if(pc.remoteDescription)await pc.addIceCandidate(d.candidate);else p.pend.push(d.candidate)}}catch(e){}}
async function flush(p){for(const c of p.pend.splice(0))try{await p.pc.addIceCandidate(c)}catch(e){}}
function dropPeer(id){const p=callS&&callS.peers.get(id);if(!p)return;try{p.pc.close()}catch(e){}if(p.el)p.el.remove();callS.peers.delete(id)}
function startTimer(){if(!callS||callS.t0)return;callS.t0=Date.now();callS.timer=setInterval(()=>{const s=Math.floor((Date.now()-callS.t0)/1000);const e=$('ctm');if(e)e.textContent=dur(s)},1000)}
async function flipCam(){if(!callS)return;callS.facing=callS.facing==='user'?'environment':'user';try{const ns=await navigator.mediaDevices.getUserMedia({video:{facingMode:callS.facing,width:{ideal:640},height:{ideal:360}}});const nt=ns.getVideoTracks()[0];
for(const p of callS.peers.values()){const s=p.pc.getSenders().find(x=>x.track&&x.track.kind==='video');if(s)await s.replaceTrack(nt)}
localS.getVideoTracks().forEach(t=>{t.stop();localS.removeTrack(t)});localS.addTrack(nt);$('lv').srcObject=localS}catch(e){toast('Impossible de changer de caméra')}}
function hangUp(){if(callS)callAsk('call:leave',{callId:callS.id});endLocal()}
/* Arrêter la sonnerie de la notification dès qu'on décroche ou que l'appel finit (appli Android et web) */
function clearCallNotif(){try{const P=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.PushNotifications;if(P&&P.removeAllDeliveredNotifications)P.removeAllDeliveredNotifications()}catch(e){}try{if(navigator.serviceWorker)navigator.serviceWorker.getRegistration().then(r=>r&&r.getNotifications().then(l=>l.forEach(n=>{if(/call|appel/i.test((n.tag||'')+(n.title||'')+(n.body||'')))n.close()})))}catch(e){}}
function endLocal(){clearCallNotif();if(!callS)return;clearInterval(callS.timer);for(const id of [...callS.peers.keys()])dropPeer(id);stopLocal();const el=$('call');if(el)el.remove();callS=null;load()}
/* Appel entrant */
function ring(d){if(callS||ringS){if(!d.group)csock.emit('call:decline',{callId:d.callId});return}ringS=d;const n=d.group?d.group.name:d.from.name;
document.body.insertAdjacentHTML('beforeend',`<div id="ring"><div style="text-align:center">${ava(d.from.id,d.from.name,d.from.avatar,110)}<h2 style="margin-top:14px">${E(n)}</h2><p>${d.group?E(d.from.name)+' lance un appel '+(d.mode==='video'?'vidéo':'audio')+' de groupe':'Appel '+(d.mode==='video'?'vidéo':'audio')+' entrant'}</p></div>
<div class="cbar"><button id="rrf" class="hang" aria-label="Refuser"><span style="display:inline-block;transform:rotate(135deg)">${ic('phone',26)}</span></button><button id="rac" class="acc" aria-label="Répondre">${ic(d.mode==='video'?'video':'phone',26)}</button></div></div>`);
$('rrf').onclick=()=>{csock.emit('call:decline',{callId:d.callId});hideRing()};
$('rac').onclick=async()=>{const x=ringS;if(!x||callS)return;const bt=$('rac'),back=()=>{bt.disabled=false;bt.style.opacity=1};bt.disabled=true;bt.style.opacity=.55;toast('Connexion…');
const ok=await Promise.race([getMedia(x.mode),new Promise(r=>setTimeout(()=>r('timeout'),10000))]);
if(ok==='timeout'){back();stopLocal();return toast('Le micro ne répond pas. Autorise-le : Paramètres, Applications, Lifetime, Autorisations, Micro')}
if(!ok){back();return}
hideRing();let r;try{r=await callAsk('call:join',{callId:x.callId})}catch(e){stopLocal();return toast('Connexion impossible : réessaie')}
if(!r||r.error){stopLocal();return toast((r&&r.error)||'Appel terminé')}enter(r,x.group?x.group.name:x.from.name)};
tone(true);if(window.refreshCallBanner)refreshCallBanner()}
function hideRing(){clearCallNotif();ringS=null;tone(false);const e=$('ring');if(e)e.remove()}
function tone(on){clearInterval(ringTm);if(!on)return;const b=()=>{try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=480;g.gain.value=.08;o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+.4)}catch(e){}if(navigator.vibrate)navigator.vibrate(300)};b();ringTm=setInterval(b,1500)}
/* Bandeau « appel en cours » dans un groupe */
async function refreshCallBanner(){const b=$('cbn');if(!b)return;if(!cur||cur.type!=='group'||callS){b.hidden=true;return}
const r=await callAsk('call:status',{type:'group',groupId:cur.id});if(!r.active){b.hidden=true;return}
b.hidden=false;b.innerHTML=`<span>Appel ${r.active.mode==='video'?'vidéo':'audio'} en cours · ${r.active.count} participant(s)</span><button class="btn" style="width:auto;padding:6px 14px" id="cjn">Rejoindre</button>`;$('cjn').onclick=()=>joinActive(r.active,cur&&cur.name)}
