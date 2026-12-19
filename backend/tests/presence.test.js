import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Server } from 'socket.io';
import { io as Client } from 'socket.io-client';
import { trackPresence, isOnline } from '../services/presence.js';

test('présence : en ligne tant qu\'au moins un appareil est connecté', async () => {
  const srv = http.createServer(), io = new Server(srv);
  io.use((s, n) => { s.userId = Number(s.handshake.auth.uid); n(); });
  trackPresence(io);
  await new Promise(r => srv.listen(0, r));
  const url = 'http://localhost:' + srv.address().port, pause = ms => new Promise(r => setTimeout(r, ms));
  const open = () => new Promise(r => { const c = Client(url, { auth: { uid: 42 }, reconnection: false }); c.on('connect', () => r(c)); });
  assert.equal(isOnline(42), false);
  const a = await open(), b = await open(); await pause(30);
  assert.equal(isOnline(42), true);
  a.close(); await pause(50); assert.equal(isOnline(42), true);
  b.close(); await pause(50); assert.equal(isOnline(42), false);
  io.close();
});

test('présence : compteur de personnes en ligne', async () => {
  const { onlineCount } = await import('../services/presence.js');
  assert.equal(typeof onlineCount(), 'number');
});
