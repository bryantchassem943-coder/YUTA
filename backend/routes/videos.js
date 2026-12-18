import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';
import { cloudinarySignature } from '../utils/cloudinary.js';

const router = express.Router();
const FOLDER = 'lamello_vibes';

// Paramètres signés pour envoyer la vidéo directement du téléphone vers Cloudinary (le secret reste côté serveur).
router.get('/upload-signature', verifyToken, asyncHandler(async (req, res) => {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME, key = process.env.CLOUDINARY_API_KEY, secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret) throw new AppError('Cloudinary non configuré sur le serveur', 503);
  const image = req.query.type === 'image';
  const params = { allowed_formats: image ? 'jpg,jpeg,png,webp' : 'mp4,mov,webm,m4v', folder: image ? 'lamello_moments' : FOLDER, timestamp: Math.floor(Date.now() / 1000) };
  res.json({ success: true, data: { cloudName: cloud, apiKey: key, resourceType: image ? 'image' : 'video', ...params, signature: cloudinarySignature(params, secret) } });
}));

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const { url, publicId } = req.body;
  const caption = String(req.body.caption || '').trim().slice(0, 300);
  const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/video/upload/`;
  if (typeof url !== 'string' || !url.startsWith(prefix) || url.length > 500) throw new AppError('Vidéo invalide', 400);
  const v = await db.one(
    'INSERT INTO videos (user_id, url, public_id, caption) VALUES ($1, $2, $3, $4) RETURNING id',
    [req.user.userId, url, typeof publicId === 'string' ? publicId.slice(0, 200) : null, caption || null]
  );
  res.status(201).json({ success: true, data: { id: v.id } });
}));

// Fil des vidéos (v1 : les plus récentes d'abord ; le tri personnalisé viendra avec les données d'usage)
router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const limit = 10, page = Math.max(1, parseInt(req.query.page) || 1);
  const rows = await db.manyOrNone(
    `SELECT v.id, v.url, v.caption, v.views, v.created_at as "createdAt",
            u.id as "userId", u.first_name as "firstName", u.last_name as "lastName", u.avatar,
            (SELECT COUNT(*)::int FROM video_likes l WHERE l.video_id = v.id) as likes,
            EXISTS (SELECT 1 FROM video_likes l WHERE l.video_id = v.id AND l.user_id = $1) as liked,
            (v.user_id = $1) as mine
     FROM videos v JOIN users u ON u.id = v.user_id
     WHERE v.is_active = true ORDER BY v.created_at DESC LIMIT $2 OFFSET $3`,
    [req.user.userId, limit, (page - 1) * limit]
  );
  res.json({ success: true, data: rows });
}));

router.post('/:id/like', verifyToken, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new AppError('Vidéo invalide', 400);
  const ins = await db.result(
    `INSERT INTO video_likes (video_id, user_id) SELECT $1::int, $2::int
     WHERE EXISTS (SELECT 1 FROM videos WHERE id = $1::int AND is_active) ON CONFLICT DO NOTHING`,
    [id, req.user.userId]
  );
  const liked = ins.rowCount === 1;
  if (!liked) await db.none('DELETE FROM video_likes WHERE video_id = $1 AND user_id = $2', [id, req.user.userId]);
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM video_likes WHERE video_id = $1', [id]);
  res.json({ success: true, data: { liked, likes: n } });
}));

router.post('/:id/view', verifyToken, asyncHandler(async (req, res) => {
  await db.none('UPDATE videos SET views = views + 1 WHERE id = $1 AND is_active', [Number(req.params.id) || 0]);
  res.json({ success: true });
}));

router.delete('/:id', verifyToken, asyncHandler(async (req, res) => {
  const v = await db.oneOrNone('UPDATE videos SET is_active = false WHERE id = $1 AND user_id = $2 RETURNING id', [Number(req.params.id) || 0, req.user.userId]);
  if (!v) throw new AppError('Vidéo introuvable ou non autorisée', 403);
  res.json({ success: true });
}));

export default router;
