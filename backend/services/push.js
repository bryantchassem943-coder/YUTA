import { fcmTo } from './fcm.js';
import db from '../config/database.js';

/* Notifications push (Web Push). Le module « web-push » et les clés VAPID sont optionnels :
   sans eux, tout continue de marcher, il n'y a simplement pas de notification quand l'app est fermée.
   Clés : npx web-push generate-vapid-keys  ->  VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…) */
let wp = null, tried = false;
async function lib() {
  if (tried) return wp;
  tried = true;
  try {
    const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
    if (!pub || !priv) return null;
    const m = await import('web-push');
    wp = m.default || m;
    wp.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:contact@example.com', pub, priv);
  } catch (e) { wp = null; console.warn('[push] indisponible :', e.message); }
  return wp;
}

export const publicKey = () => process.env.VAPID_PUBLIC_KEY || null;

export async function pushTo(userId, payload, opts = {}) {
  fcmTo(userId, payload, opts).catch(() => {});
  const w = await lib();
  if (!w) return;
  try {
    const r = await db.one('SELECT COUNT(*)::int AS n FROM messages WHERE receiver_id = $1 AND is_read = false AND deleted_at IS NULL', [userId]);
    payload = { ...payload, count: r.n };
  } catch (e) { /* le compteur est facultatif */ }
  const subs = await db.manyOrNone('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [userId]);
  await Promise.all(subs.map(async s => {
    try {
      await w.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload),
        { TTL: opts.ttl || 3600, urgency: opts.urgent ? 'high' : 'normal' });
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await db.none('DELETE FROM push_subscriptions WHERE id = $1', [s.id]).catch(() => {});
    }
  }));
}

/* Texte court et sans média lourd pour l'aperçu d'une notification */
export function preview(content) {
  if (typeof content !== 'string') return 'Nouveau message';
  if (content.startsWith('::re::')) content = content.replace(/^::re::[^:]*::/, '');
  if (content.startsWith('data:image') || /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(content)) return '📷 Photo';
  if (content.startsWith('data:audio')) return '🎤 Message vocal';
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(content)) return '🎬 Vidéo';
  if (content.startsWith('::sticker::')) return 'Sticker';
  return content.slice(0, 120);
}
