import express from 'express';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { verifyToken } from '../middleware/auth.js';
import db from '../config/database.js';
import { publicKey } from '../services/push.js';
import { fcmTo } from '../services/fcm.js';

const router = express.Router();

router.get('/key', (req, res) => res.json({ success: true, data: { key: publicKey() } }));

router.post('/subscribe', verifyToken, asyncHandler(async (req, res) => {
  const s = req.body || {};
  const ok = s.endpoint && typeof s.endpoint === 'string' && s.endpoint.length < 800 && s.endpoint.startsWith('https://')
    && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string';
  if (!ok) throw new AppError('Abonnement invalide', 400);
  await db.none(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
    [req.user.userId, s.endpoint, s.keys.p256dh, s.keys.auth]);
  res.json({ success: true });
}));

router.post('/unsubscribe', verifyToken, asyncHandler(async (req, res) => {
  await db.none('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [String(req.body.endpoint || ''), req.user.userId]);
  res.json({ success: true });
}));

router.post('/fcm', verifyToken, asyncHandler(async (req, res) => {
  const t = req.body && req.body.token;
  if (typeof t !== 'string' || t.length < 20 || t.length > 400) throw new AppError('Jeton invalide', 400);
  const row = await db.one(`INSERT INTO fcm_tokens (token, user_id) VALUES ($1, $2)
    ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id RETURNING (xmax = 0) AS fresh`, [t, req.user.userId]);
  res.json({ success: true });
  // Nouvel appareil : notification de bienvenue (confirme que les notifications fonctionnent)
  if (row.fresh) fcmTo(req.user.userId, { title: 'Lifetime', body: 'Notifications activées ✅ Tu recevras tes messages et appels ici.', tag: 'welcome', url: '/', kind: 'info' }).catch(() => {});
}));

router.post('/fcm/remove', verifyToken, asyncHandler(async (req, res) => {
  await db.none('DELETE FROM fcm_tokens WHERE token = $1 AND user_id = $2', [String(req.body.token || ''), req.user.userId]);
  res.json({ success: true });
}));

export default router;
