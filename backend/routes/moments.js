import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

// Moments des dernières 24 h : les miens + ceux des personnes avec qui j'ai déjà échangé des messages
router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const rows = await db.manyOrNone(
    `SELECT m.id, m.kind, m.content, m.media_url as "mediaUrl", m.bg, m.created_at as "createdAt",
            u.id as "userId", u.first_name as "firstName", u.last_name as "lastName", u.avatar,
            (m.user_id = $1) as mine,
            EXISTS (SELECT 1 FROM moment_views v WHERE v.moment_id = m.id AND v.viewer_id = $1) as seen,
            CASE WHEN m.user_id = $1 THEN (SELECT COUNT(*)::int FROM moment_views v WHERE v.moment_id = m.id) END as views
     FROM moments m JOIN users u ON u.id = m.user_id
     WHERE m.created_at > NOW() - INTERVAL '24 hours'
       AND (m.user_id = $1 OR EXISTS (SELECT 1 FROM messages x
            WHERE (x.sender_id = $1 AND x.receiver_id = m.user_id) OR (x.receiver_id = $1 AND x.sender_id = m.user_id)))
     ORDER BY m.created_at ASC`,
    [req.user.userId]
  );
  res.json({ success: true, data: rows });
}));

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const { kind } = req.body;
  const content = String(req.body.content || '').trim().slice(0, 500);
  const bg = /^#[0-9a-fA-F]{6}$/.test(req.body.bg || '') ? req.body.bg : null;
  let mediaUrl = null;
  if (kind === 'text') {
    if (!content) throw new AppError('Texte requis', 400);
  } else if (kind === 'image' || kind === 'video') {
    mediaUrl = req.body.mediaUrl;
    const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/${kind}/upload/`;
    if (typeof mediaUrl !== 'string' || !mediaUrl.startsWith(prefix) || mediaUrl.length > 500) throw new AppError('Média invalide', 400);
  } else throw new AppError('Type de moment invalide', 400);
  const { n } = await db.one("SELECT COUNT(*)::int AS n FROM moments WHERE user_id = $1 AND created_at > NOW() - INTERVAL '24 hours'", [req.user.userId]);
  if (n >= 20) throw new AppError('Limite de 20 moments par jour atteinte', 429);
  const m = await db.one(
    'INSERT INTO moments (user_id, kind, content, media_url, bg) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [req.user.userId, kind, kind === 'text' ? content : null, mediaUrl, kind === 'text' ? bg : null]
  );
  res.status(201).json({ success: true, data: { id: m.id } });
}));

router.post('/:id/view', verifyToken, asyncHandler(async (req, res) => {
  await db.none('INSERT INTO moment_views (moment_id, viewer_id) SELECT $1::int, $2::int WHERE EXISTS (SELECT 1 FROM moments WHERE id = $1::int) ON CONFLICT DO NOTHING', [Number(req.params.id) || 0, req.user.userId]);
  res.json({ success: true });
}));

router.delete('/:id', verifyToken, asyncHandler(async (req, res) => {
  const m = await db.oneOrNone('DELETE FROM moments WHERE id = $1 AND user_id = $2 RETURNING id', [Number(req.params.id) || 0, req.user.userId]);
  if (!m) throw new AppError('Moment introuvable ou non autorisé', 403);
  res.json({ success: true });
}));

export default router;
