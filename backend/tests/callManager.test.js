import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Server } from 'socket.io';
import { io as Client } from 'socket.io-client';
import { createCallManager, buildIceServers } from '../services/callManager.js';

async function setup(opts = {}) {
  const history = [];
  const contacts = new Set(['1:2', '2:1', '1:3', '3:1']);
  const groups = { 10: { id: 10, name: 'Famille', members: [1, 2, 3, 4, 5, 6, 7] } };
  const store = { canDm: async (a, b) => contacts.has(`${a}:${b}`), group: async id => groups[id] || null,
    user: async id => ({ id, name: 'U' + id, avatar: null }), saveHistory: async h => { history.push(h); } };
  const srv = http.createServer(); const io = new Server(srv);
  io.use((s, n) => { s.userId = Number(s.handshake.auth.uid); n(); });
  io.on('connection', s => s.join('user-' + s.userId));
  createCallManager({ io, store, ringMs: opts.ringMs || 5000 }).register(io);
  await new Promise(r => srv.listen(0, r));
  const port = srv.address().port, clients = [];
  const connect = async uid => { const c = Client('http://localhost:' + port, { auth: { uid }, reconnection: false }); clients.push(c); await new Promise(r => c.on('connect', r)); return c; };
  const close = () => { clients.forEach(c => c.close()); io.close(); };
  return { connect, close, history };
}
const ask = (c, ev, p) => new Promise(r => c.emit(ev, p, r));
const next = (c, ev, ms = 1500) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout ' + ev)), ms); c.once(ev, d => { clearTimeout(t); res(d); }); });
const pause = ms => new Promise(r => setTimeout(r, ms));

test('appel 1 contre 1 : sonnerie, réponse, signalisation, fin et historique', async () => {
  const t = await setup(); const a = await t.connect(1), b = await t.connect(2);
  const inc = next(b, 'call:incoming');
  const s = await ask(a, 'call:start', { type: 'dm', userId: 2, mode: 'video' });
  assert.ok(s.callId && Array.isArray(s.ice) && s.peers.length === 0);
  const ring = await inc; assert.equal(ring.from.id, 1); assert.equal(ring.mode, 'video');
  const joined = next(a, 'call:peer-joined');
  const j = await ask(b, 'call:join', { callId: s.callId }); assert.equal(j.peers.length, 1);
  assert.equal((await joined).user.id, 2);
  const sig = next(a, 'call:signal');
  assert.deepEqual(await ask(b, 'call:signal', { callId: s.callId, to: 1, data: { type: 'offer', sdp: 'x' } }), { ok: true });
  assert.equal((await sig).from, 2);
  const ended = next(b, 'call:ended'); await ask(a, 'call:leave', { callId: s.callId });
  assert.equal((await ended).status, 'ended'); await pause(50);
  assert.equal(t.history[0].status, 'ended'); t.close();
});

test('autorisations : pas d\'appel hors contacts, pas de signal ni de jonction pour un tiers', async () => {
  const t = await setup(); const a = await t.connect(1), c = await t.connect(3), d = await t.connect(4);
  assert.match((await ask(d, 'call:start', { type: 'dm', userId: 1, mode: 'audio' })).error, /déjà discuté/);
  const s = await ask(a, 'call:start', { type: 'dm', userId: 2, mode: 'audio' });
  assert.match((await ask(c, 'call:join', { callId: s.callId })).error, /non autorisé/);
  assert.match((await ask(c, 'call:signal', { callId: s.callId, to: 1, data: { type: 'offer' } })).error, /refusé/);
  assert.match((await ask(a, 'call:signal', { callId: s.callId, to: 1, data: { type: 'nimporte' } })).error, /refusé|invalide/);
  t.close();
});

test('limites de participants : 4 en vidéo, 6 en audio', async () => {
  const t = await setup(); const cs = {}; for (let i = 1; i <= 7; i++) cs[i] = await t.connect(i);
  const v = await ask(cs[1], 'call:start', { type: 'group', groupId: 10, mode: 'video' });
  for (const i of [2, 3, 4]) assert.ok(!(await ask(cs[i], 'call:join', { callId: v.callId })).error);
  assert.match((await ask(cs[5], 'call:join', { callId: v.callId })).error, /complet \(4/);
  for (const i of [1, 2, 3, 4]) await ask(cs[i], 'call:leave', { callId: v.callId });
  await pause(50);
  const a = await ask(cs[1], 'call:start', { type: 'group', groupId: 10, mode: 'audio' });
  for (const i of [2, 3, 4, 5, 6]) assert.ok(!(await ask(cs[i], 'call:join', { callId: a.callId })).error);
  assert.match((await ask(cs[7], 'call:join', { callId: a.callId })).error, /complet \(6/);
  assert.equal((await ask(cs[7], 'call:status', { type: 'group', groupId: 10 })).active.count, 6);
  t.close();
});

test('appel sans réponse : fin automatique et historique « manqué »', async () => {
  const t = await setup({ ringMs: 100 }); const a = await t.connect(1), b = await t.connect(2);
  await ask(a, 'call:start', { type: 'dm', userId: 2, mode: 'audio' });
  assert.equal((await next(b, 'call:ended')).status, 'missed'); await pause(50);
  assert.equal(t.history[0].status, 'missed'); t.close();
});

test('refus d\'un appel 1 contre 1', async () => {
  const t = await setup(); const a = await t.connect(1), b = await t.connect(2);
  const s = await ask(a, 'call:start', { type: 'dm', userId: 2, mode: 'audio' });
  const ended = next(a, 'call:ended'); await ask(b, 'call:decline', { callId: s.callId });
  assert.equal((await ended).status, 'declined'); t.close();
});

test('serveurs ICE : STUN seul, TURN fixe, TURN temporaire', () => {
  assert.equal(buildIceServers({}, 1).length, 1);
  const fixed = buildIceServers({ TURN_URLS: 'turn:a:3478, turns:a:443', TURN_USERNAME: 'u', TURN_CREDENTIAL: 'p' }, 1);
  assert.deepEqual(fixed[1].urls, ['turn:a:3478', 'turns:a:443']);
  const temp = buildIceServers({ TURN_URLS: 'turn:a:3478', TURN_SECRET: 's' }, 7, 1000000);
  assert.equal(temp[1].username, '4600:7'); assert.ok(temp[1].credential.length > 10);
});
