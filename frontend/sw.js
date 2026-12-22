// Service worker LIFETIME : l'app s'ouvre sans connexion (coquille en cache), catalogue lisible hors ligne.
// Jamais de cache pour l'auth, paiements, messages, commandes, KYC, assistant ni pour le temps réel (socket.io).
const V = 'lifetime-v20';
const MEDIA = 'lamello-media-v1';
const SHELL = ['/js/store.js', '/', '/index.html', '/css/lamello.css', '/js/safe.js', '/js/icons.js', '/js/stickers.js', '/js/chatlist.js', '/js/chat.js', '/js/chatx.js', '/js/groups.js', '/js/account.js', '/js/vibes.js', '/js/contacts.js', '/js/call.js', '/socket.io/socket.io.js', '/manifest.webmanifest', '/offline.html', '/icons/logo-header.png', '/icons/logo-full.png', '/icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== MEDIA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'GET' && url.hostname === 'res.cloudinary.com' && url.pathname.includes('/image/upload/')) { e.respondWith(cachedImage(req)); return; }
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/socket.io/') && url.pathname !== '/socket.io/socket.io.js') return;
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname.startsWith('/api/products') || url.pathname.startsWith('/api/shops')) {
      e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); return r; } return caches.match(req).then(h => h || r); }).catch(() => caches.match(req)));
    }
    return;
  }
  if (req.mode === 'navigate') {
    // Affichage immédiat depuis le cache, mise à jour en arrière-plan (lancement rapide même avec une mauvaise connexion)
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); } return r; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => caches.match('/offline.html'));
    }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

// Images Cloudinary (avatars, statuts, produits) : gardées pour rester visibles hors connexion (250 images maximum)
async function cachedImage(req) {
  const c = await caches.open(MEDIA), hit = await c.match(req.url);
  if (hit) return hit;
  try {
    const r = await fetch(req.url, { mode: 'cors' });
    if (r.ok) { c.put(req.url, r.clone()); c.keys().then(ks => ks.length > 250 && Promise.all(ks.slice(0, ks.length - 250).map(k => c.delete(k)))); }
    return r;
  } catch (e) { return fetch(req).catch(() => Response.error()); }
}

// Notifications push : messages, invitations et appels, même application fermée
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'Lifetime', body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const call = d.kind === 'call';
    try { if (typeof d.count === 'number' && self.navigator.setAppBadge) { d.count > 0 ? await self.navigator.setAppBadge(d.count) : await self.navigator.clearAppBadge(); } } catch (x) {}
    if (!call && wins.some(w => w.visibilityState === 'visible' && w.focused)) return;
    await self.registration.showNotification(d.title || 'Lifetime', {
      body: d.body || '', tag: d.tag || 'lifetime', renotify: true,
      icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
      vibrate: call ? [400, 200, 400, 200, 400, 200, 400] : [120, 60, 120],
      requireInteraction: call, data: { url: d.url || '/' }
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { await w.focus(); w.postMessage({ type: 'open', url }); return; } }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
