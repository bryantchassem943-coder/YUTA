// Envoi FCM vers l'application Android (messages de données à priorité haute :
// c'est l'appli qui affiche la notification ou fait sonner l'appel, même écran verrouillé).
import db from '../config/database.js';

let app = null, tried = false;
async function messaging() {
  if (tried) return app;
  tried = true;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const admin = (await import('firebase-admin')).default;
    const json = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    app = admin.initializeApp({ credential: admin.credential.cert(json) }, 'lifetime').messaging();
  } catch (e) { console.warn('[fcm] indisponible :', e.message); app = null; }
  return app;
}

export const fcmReady = async () => !!(await messaging());

export async function fcmTo(userId, payload, opts = {}) {
  const m = await messaging();
  if (!m) return;
  const rows = await db.manyOrNone('SELECT token FROM fcm_tokens WHERE user_id = $1', [userId]);
  if (!rows.length) return;
  const data = {};
  for (const [k, v] of Object.entries(payload || {})) if (v != null) data[k] = String(v);
  const res = await m.sendEachForMulticast({
    tokens: rows.map(r => r.token), data,
    android: { priority: 'high', ttl: (opts.ttl || 3600) * 1000 }
  }).catch(() => null);
  if (!res) return;
  const dead = [];
  res.responses.forEach((r, i) => {
    const c = r.error && r.error.code;
    if (c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token') dead.push(rows[i].token);
  });
  if (dead.length) await db.none('DELETE FROM fcm_tokens WHERE token IN ($1:csv)', [dead]).catch(() => {});
}
