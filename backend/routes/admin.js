import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { verifyAdmin, isAdmin } from '../middleware/admin.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';
import { onlineCount } from '../services/presence.js';

const router = express.Router();
const TZ = process.env.ADMIN_TZ || 'Africa/Douala';

// Pour n'importe quel compte connecté : est-ce un administrateur ? (affiche ou non le lien « Administration »)
router.get('/check', verifyToken, (req, res) => res.json({ success: true, data: { admin: isAdmin(req.user.userId) } }));

router.get('/stats', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const one = (sql, p = []) => db.one(sql, p);
  const [u, msgs, content, mom, orders, reps, shops, series] = await Promise.all([
    one(`SELECT COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE (created_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date)::int AS "newToday",
           COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS "new7d",
           COUNT(*) FILTER (WHERE last_seen_at > now() - interval '7 days')::int AS "active7d",
           COUNT(*) FILTER (WHERE phone IS NOT NULL)::int AS "withPhone"
         FROM users WHERE user_type <> 'team'`, [TZ]),
    one(`SELECT
           (SELECT COUNT(*)::int FROM messages WHERE (created_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date)
         + (SELECT COUNT(*)::int FROM group_messages WHERE (created_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date) AS today,
           (SELECT COUNT(*)::int FROM messages) + (SELECT COUNT(*)::int FROM group_messages) AS total`, [TZ]),
    one(`SELECT COUNT(*) FILTER (WHERE kind = 'video')::int AS videos, COUNT(*) FILTER (WHERE kind = 'image')::int AS photos,
           (SELECT COUNT(*)::int FROM video_comments WHERE deleted_at IS NULL) AS comments,
           (SELECT COUNT(*)::int FROM video_likes) AS likes
         FROM videos WHERE is_active`),
    one("SELECT COUNT(*)::int AS last24h FROM moments WHERE created_at > now() - interval '24 hours'"),
    one("SELECT COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid, COUNT(*)::int AS total FROM orders"),
    one("SELECT COUNT(*) FILTER (WHERE status = 'open')::int AS open, COUNT(*)::int AS total FROM reports"),
    one("SELECT (SELECT COUNT(*)::int FROM shops) AS shops, (SELECT COUNT(*)::int FROM products WHERE is_active) AS products, (SELECT COUNT(*)::int FROM chat_groups) AS groups"),
    db.manyOrNone(
      `SELECT to_char(d::date, 'YYYY-MM-DD') AS day, COUNT(u.id)::int AS n
       FROM generate_series((now() AT TIME ZONE $1)::date - 13, (now() AT TIME ZONE $1)::date, interval '1 day') d
       LEFT JOIN users u ON (u.created_at AT TIME ZONE $1)::date = d::date AND u.user_type <> 'team'
       GROUP BY d ORDER BY d`, [TZ])
  ]);
  const online = onlineCount();
  res.json({ success: true, data: {
    users: { ...u, online }, messages: msgs, posts: content, moments: mom, orders, reports: reps, extra: shops, signups: series, tz: TZ
  } });
}));

const PREVIEW = {
  video: `SELECT caption AS text, url, kind FROM videos WHERE id = $1`,
  comment: `SELECT content AS text FROM video_comments WHERE id = $1`,
  moment: `SELECT COALESCE(content, media_url) AS text, kind FROM moments WHERE id = $1`,
  message: `SELECT LEFT(CASE WHEN content LIKE 'data:%' THEN '[média]' ELSE content END, 200) AS text FROM messages WHERE id = $1`,
  product: `SELECT name AS text FROM products WHERE id = $1`,
  shop: `SELECT name AS text FROM shops WHERE id = $1`,
  user: `SELECT first_name || ' ' || COALESCE(last_name, '') AS text FROM users WHERE id = $1`
};

router.get('/reports', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const status = req.query.status === 'closed' ? 'closed' : 'open';
  const rows = await db.manyOrNone(
    `SELECT r.id, r.target_type AS "targetType", r.target_id AS "targetId", r.reason, r.status, r.created_at AS "createdAt",
            u.first_name || ' ' || COALESCE(u.last_name, '') AS reporter
     FROM reports r JOIN users u ON u.id = r.reporter_id WHERE r.status = $1 ORDER BY r.created_at DESC LIMIT 100`, [status]);
  for (const r of rows) {
    r.preview = PREVIEW[r.targetType] ? await db.oneOrNone(PREVIEW[r.targetType], [r.targetId]).catch(() => null) : null;
  }
  res.json({ success: true, data: rows });
}));

// Traiter un signalement : « dismiss » le classe sans suite, « remove » retire aussi le contenu quand c'est possible
router.put('/reports/:id', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  const id = Number(req.params.id), action = req.body.action;
  if (!Number.isInteger(id) || !['dismiss', 'remove'].includes(action)) throw new AppError('Requête invalide', 400);
  const r = await db.oneOrNone("UPDATE reports SET status = 'closed' WHERE id = $1 RETURNING target_type, target_id", [id]);
  if (!r) throw new AppError('Signalement introuvable', 404);
  let removed = false;
  if (action === 'remove') {
    const t = r.target_type, tid = r.target_id;
    if (t === 'video') removed = (await db.result('UPDATE videos SET is_active = false WHERE id = $1', [tid])).rowCount > 0;
    else if (t === 'comment') removed = (await db.result('UPDATE video_comments SET deleted_at = NOW() WHERE id = $1', [tid])).rowCount > 0;
    else if (t === 'moment') removed = (await db.result('DELETE FROM moments WHERE id = $1', [tid])).rowCount > 0;
    else if (t === 'message') removed = (await db.result('UPDATE messages SET deleted_at = NOW() WHERE id = $1', [tid])).rowCount > 0;
    else if (t === 'product') removed = (await db.result('UPDATE products SET is_active = false WHERE id = $1', [tid])).rowCount > 0;
  }
  res.json({ success: true, data: { removed } });
}));

export default router;
