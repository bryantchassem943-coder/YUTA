import crypto from 'crypto';

// Appels audio/vidéo en WebRTC maillé : le serveur ne fait QUE de la signalisation (jamais d'audio ni de vidéo).
// Les appels vivent en mémoire (une instance de serveur) ; l'historique est écrit dans la conversation à la fin.
export const LIMITS = { video: 4, audio: 6 };

export function buildIceServers(env = process.env, userId = 0, nowMs = Date.now()) {
  const ice = [{ urls: ['stun:stun.l.google.com:19302'] }];
  const urls = String(env.TURN_URLS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (urls.length && env.TURN_SECRET) {
    // Identifiants temporaires (1 h), compatibles coturn « use-auth-secret » : pas de mot de passe fixe exposé aux clients
    const username = `${Math.floor(nowMs / 1000) + 3600}:${userId}`;
    ice.push({ urls, username, credential: crypto.createHmac('sha1', env.TURN_SECRET).update(username).digest('base64') });
  } else if (urls.length && env.TURN_USERNAME && env.TURN_CREDENTIAL) {
    ice.push({ urls, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
  }
  return ice;
}

// TURN Cloudflare : on demande des identifiants temporaires à Cloudflare (clé TURN créée dans le tableau de bord Cloudflare)
let cfCache = { at: 0, ice: [] };
export async function cloudflareIce(env = process.env, fetchFn = globalThis.fetch) {
  const id = env.CLOUDFLARE_TURN_KEY_ID, token = env.CLOUDFLARE_TURN_KEY_TOKEN;
  if (!id || !token || typeof fetchFn !== 'function') return [];
  if (Date.now() - cfCache.at < 3600 * 1000 && cfCache.ice.length) return cfCache.ice;
  try {
    const r = await fetchFn(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    // Cloudflare répond { iceServers: [ {urls:[stun…]}, {urls:[turn…], username, credential} ] }
    const list = Array.isArray(d.iceServers) ? d.iceServers : d.iceServers ? [d.iceServers] : [];
    const turn = list.filter(x => x && x.credential).map(x => ({ ...x, urls: (Array.isArray(x.urls) ? x.urls : [x.urls]).filter(u => !/^turn:.*:53(\?|$)/.test(u)) })).filter(x => x.urls.length);
    if (turn.length) cfCache = { at: Date.now(), ice: turn };
    return turn;
  } catch (e) { console.error('[turn] Cloudflare :', e.message); return cfCache.ice; }
}

// Outil de diagnostic : dit pourquoi le TURN Cloudflare n'est pas utilisé (aucun secret n'est renvoyé)
export async function turnCheck(env = process.env, fetchFn = globalThis.fetch) {
  const out = { id: !!env.CLOUDFLARE_TURN_KEY_ID, token: !!env.CLOUDFLARE_TURN_KEY_TOKEN,
    variablesVues: Object.keys(env).filter(k => /TURN|CLOUDFLARE/i.test(k)).sort() };
  if (!out.id || !out.token) { out.probleme = 'Variable manquante ou mal écrite dans Render (voir variablesVues)'; return out; }
  try {
    const r = await fetchFn(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CLOUDFLARE_TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.CLOUDFLARE_TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 600 }) });
    out.statut = r.status;
    const t = await r.text();
    if (!r.ok) { out.probleme = 'Cloudflare refuse ces identifiants'; out.reponse = t.slice(0, 200); return out; }
    const d = JSON.parse(t), list = Array.isArray(d.iceServers) ? d.iceServers : [d.iceServers];
    out.serveursTurn = list.filter(x => x && x.credential).length; out.ok = out.serveursTurn > 0;
  } catch (e) { out.probleme = 'Appel impossible : ' + e.message; }
  return out;
}

export function createCallManager({ io, store, env = process.env, ringMs = 60000, notify = null }) {
  const calls = new Map();
  const byKey = new Map();
  const room = id => `user-${id}`;
  const err = message => ({ error: message });
  const pub = u => ({ id: u.id, name: u.name, avatar: u.avatar || null });
  const toSock = (p, ev, data) => io.to(p.socketId).emit(ev, data);
  const keyFor = (type, a, b) => (type === 'dm' ? `dm:${Math.min(a, b)}:${Math.max(a, b)}` : `group:${a}`);

  async function resolveTarget(userId, p) {
    if (p.type === 'dm') {
      const other = Number(p.userId);
      if (!Number.isInteger(other) || other < 1 || other === userId) return err('Appel invalide');
      if (!(await store.canDm(userId, other))) return err('Tu ne peux appeler que les personnes avec qui tu as déjà discuté');
      return { key: keyFor('dm', userId, other), invitees: [other], group: null, dmPeer: other };
    }
    if (p.type === 'group') {
      const g = await store.group(Number(p.groupId));
      if (!g || !g.members.includes(userId)) return err('Groupe introuvable');
      return { key: keyFor('group', g.id), invitees: g.members.filter(m => m !== userId), group: { id: g.id, name: g.name }, dmPeer: null };
    }
    return err('Appel invalide');
  }

  async function start(socket, p) {
    const userId = socket.userId;
    const t = await resolveTarget(userId, p);
    if (t.error) return t;
    const active = byKey.get(t.key);
    if (active && calls.has(active)) return join(socket, { callId: active });
    const mode = p.mode === 'video' ? 'video' : 'audio';
    const me = await store.user(userId);
    const raced = byKey.get(t.key);
    if (raced && calls.has(raced)) return join(socket, { callId: raced });
    const call = {
      id: crypto.randomBytes(8).toString('hex'), key: t.key, type: p.type, mode, group: t.group, dmPeer: t.dmPeer, starter: userId,
      startedAt: Date.now(), connectedAt: null, declined: false, invitees: new Set(t.invitees),
      participants: new Map(), everJoined: new Set([userId]), ringTimer: null
    };
    call.participants.set(userId, { user: me, socketId: socket.id, signals: 0 });
    calls.set(call.id, call);
    byKey.set(call.key, call.id);
    for (const id of t.invitees) io.to(room(id)).emit('call:incoming', { callId: call.id, mode, from: pub(me), group: t.group });
    // Notification push : fait sonner / vibrer le téléphone quand l'application est fermée (sans effet si l'app est ouverte)
    if (notify) {
      const payload = { title: t.group ? t.group.name : me.name, body: mode === 'video' ? 'Appel vidéo entrant…' : 'Appel entrant…', tag: 'call-' + call.id, kind: 'call', url: '/?call=' + call.id };
      const ringAll = () => { for (const id of t.invitees) Promise.resolve(notify(id, payload, { urgent: true, ttl: 60 })).catch(() => {}); };
      ringAll();
      // L'appel continue de sonner chez l'appelant : on relance la notification tant que personne n'a décroché
      for (const delay of [20000, 40000]) {
        const tm = setTimeout(() => { if (calls.has(call.id) && call.everJoined.size < 2) ringAll(); }, delay);
        if (tm.unref) tm.unref();
      }
    }
    call.ringTimer = setTimeout(() => { if (call.everJoined.size < 2) end(call); }, ringMs);
    if (call.ringTimer.unref) call.ringTimer.unref();
    return { callId: call.id, mode, ice: [...buildIceServers(env, userId), ...await cloudflareIce(env)], peers: [] };
  }

  async function join(socket, p) {
    const userId = socket.userId;
    const call = calls.get(String(p.callId || ''));
    if (!call) return err('Cet appel est terminé');
    if (call.starter !== userId && !call.invitees.has(userId)) return err('Appel non autorisé');
    const me = await store.user(userId);
    if (!calls.has(call.id)) return err('Cet appel est terminé');
    const already = call.participants.has(userId);
    if (!already && call.participants.size >= LIMITS[call.mode]) return err(`Appel complet (${LIMITS[call.mode]} participants maximum)`);
    const others = [...call.participants.entries()].filter(([id]) => id !== userId);
    for (const [, v] of others) toSock(v, 'call:peer-joined', { callId: call.id, user: pub(me) });
    call.participants.set(userId, { user: me, socketId: socket.id, signals: 0 });
    call.everJoined.add(userId);
    if (!call.connectedAt && call.everJoined.size >= 2) { call.connectedAt = Date.now(); clearTimeout(call.ringTimer); }
    return { callId: call.id, mode: call.mode, ice: [...buildIceServers(env, userId), ...await cloudflareIce(env)], peers: others.map(([, v]) => pub(v.user)) };
  }

  function signal(socket, p) {
    const call = calls.get(String(p.callId || ''));
    const from = call && call.participants.get(socket.userId);
    const target = call && call.participants.get(Number(p.to));
    if (!call || !from || !target) return err('Signal refusé');
    const d = p.data;
    if (!d || typeof d !== 'object' || !['offer', 'answer', 'candidate'].includes(d.type)) return err('Signal invalide');
    if (JSON.stringify(d).length > 20000 || ++from.signals > 2000) return err('Signal refusé');
    toSock(target, 'call:signal', { callId: call.id, from: socket.userId, data: d });
    return { ok: true };
  }

  function removeParticipant(call, userId) {
    if (!call.participants.delete(userId)) return;
    for (const [, v] of call.participants) toSock(v, 'call:peer-left', { callId: call.id, userId });
    const left = call.participants.size;
    if (left === 0 || (call.type === 'dm' && call.connectedAt && left < 2)) end(call);
  }

  function end(call) {
    if (!calls.has(call.id)) return;
    clearTimeout(call.ringTimer);
    calls.delete(call.id);
    byKey.delete(call.key);
    const status = call.connectedAt ? 'ended' : call.declined ? 'declined' : 'missed';
    const seconds = call.connectedAt ? Math.round((Date.now() - call.connectedAt) / 1000) : 0;
    const everyone = new Set([call.starter, ...call.invitees]);
    for (const id of everyone) io.to(room(id)).emit('call:ended', { callId: call.id, status });
    Promise.resolve(store.saveHistory({ call, status, seconds })).then(() => {
      if (call.type === 'dm') {
        io.to(room(call.dmPeer)).emit('message', { sender_id: call.starter });
        io.to(room(call.starter)).emit('message', { sender_id: call.dmPeer });
      } else for (const id of everyone) io.to(room(id)).emit('group-message', { groupId: call.group.id });
    }).catch(e => console.error('[call] historique', e.message));
  }

  function leave(socket, p) {
    const call = calls.get(String(p.callId || ''));
    if (call) removeParticipant(call, socket.userId);
    return { ok: true };
  }

  function decline(socket, p) {
    const call = calls.get(String(p.callId || ''));
    if (call && call.invitees.has(socket.userId) && call.type === 'dm' && !call.connectedAt) { call.declined = true; end(call); }
    return { ok: true };
  }

  async function status(socket, p) {
    const t = await resolveTarget(socket.userId, p);
    if (t.error) return { active: null };
    const id = byKey.get(t.key);
    const call = id && calls.get(id);
    return { active: call ? { callId: call.id, mode: call.mode, count: call.participants.size } : null };
  }

  function dropSocket(socket) {
    for (const call of [...calls.values()]) {
      for (const [uid, v] of call.participants) if (v.socketId === socket.id) removeParticipant(call, uid);
    }
  }

  function register(ioServer) {
    ioServer.on('connection', socket => {
      // Appel en train de sonner pendant que l'appli était fermée (ouverture depuis la notification) :
      // on le présente de nouveau dès que l'appareil se reconnecte
      setTimeout(() => {
        for (const c of calls.values()) {
          if (c.everJoined.size >= 2 || c.declined || !c.invitees.has(socket.userId) || c.participants.has(socket.userId)) continue;
          if (Date.now() - c.startedAt > ringMs) continue;
          const starter = c.participants.get(c.starter);
          if (!starter) continue;
          socket.emit('call:incoming', { callId: c.id, mode: c.mode, from: pub(starter.user), group: c.group });
        }
      }, 700);
      const wrap = fn => async (payload, ack) => {
        try {
          const r = await fn(socket, payload && typeof payload === 'object' ? payload : {});
          if (typeof ack === 'function') ack(r);
        } catch (e) {
          console.error('[call]', e.message);
          if (typeof ack === 'function') ack(err('Erreur serveur'));
        }
      };
      socket.on('call:start', wrap(start));
      socket.on('call:join', wrap(join));
      socket.on('call:signal', wrap(signal));
      socket.on('call:leave', wrap(leave));
      socket.on('call:decline', wrap(decline));
      socket.on('call:status', wrap(status));
      socket.on('disconnect', () => dropSocket(socket));
    });
  }

  return { register, start, join, signal, leave, decline, status, calls };
}
