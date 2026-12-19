import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();
const MAX_STICKERS = 60;

router.get('/mine', verifyToken, asyncHandler(async (req, res) => {
  const rows = await db.manyOrNone('SELECT id, url FROM user_stickers WHERE user_id = $1 ORDER BY id DESC', [req.user.userId]);
  res.json({ success: true, data: rows });
}));

// Créer un sticker : l'image est déjà sur Cloudinary (envoi signé depuis le téléphone), on enregistre son adresse
router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const url = req.body.url;
  const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
  if (typeof url !== 'string' || !url.startsWith(prefix) || url.length > 500 || !/^[A-Za-z0-9_\-./,%:]+$/.test(url.slice(8))) throw new AppError('Image invalide', 400);
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM user_stickers WHERE user_id = $1', [req.user.userId]);
  if (n >= MAX_STICKERS) throw new AppError(`Tu peux avoir ${MAX_STICKERS} stickers au maximum`, 400);
  const s = await db.one('INSERT INTO user_stickers (user_id, url) VALUES ($1, $2) RETURNING id, url', [req.user.userId, url]);
  res.status(201).json({ success: true, data: s });
}));

router.delete('/:id', verifyToken, asyncHandler(async (req, res) => {
  const r = await db.oneOrNone('DELETE FROM user_stickers WHERE id = $1 AND user_id = $2 RETURNING id', [Number(req.params.id) || 0, req.user.userId]);
  if (!r) throw new AppError('Sticker introuvable', 404);
  res.json({ success: true });
}));

export default router;
