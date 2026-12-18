import express from 'express';
import { isOnline } from '../services/presence.js';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

// Confidentialité : présence en ligne et confirmations de lecture (réciproques, comme sur WhatsApp)
router.get('/privacy', verifyToken, asyncHandler(async (req, res) => {
  const p = await db.one('SELECT show_online AS "showOnline", read_receipts AS "readReceipts" FROM users WHERE id = $1', [req.user.userId]);
  res.json({ success: true, data: p });
}));
router.put('/privacy', verifyToken, asyncHandler(async (req, res) => {
  const a = typeof req.body.showOnline === 'boolean' ? req.body.showOnline : null;
  const b = typeof req.body.readReceipts === 'boolean' ? req.body.readReceipts : null;
  await db.none('UPDATE users SET show_online = COALESCE($1, show_online), read_receipts = COALESCE($2, read_receipts) WHERE id = $3', [a, b, req.user.userId]);
  res.json({ success: true });
}));
router.get('/presence', verifyToken, asyncHandler(async (req, res) => {
  const ids = [...new Set(String(req.query.ids || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 100);
  const me = await db.one('SELECT show_online FROM users WHERE id = $1', [req.user.userId]);
  if (!me.show_online || !ids.length) return res.json({ success: true, data: {} });
  const rows = await db.manyOrNone('SELECT id FROM users WHERE id = ANY($1::int[]) AND show_online = true', [ids]);
  const out = {};
  rows.forEach(r => { if (isOnline(r.id)) out[r.id] = true; });
  res.json({ success: true, data: out });
}));

// Photo de profil : l'image est envoyée directement à Cloudinary (envoi signé), on enregistre seulement son adresse
router.put('/avatar', verifyToken, asyncHandler(async (req, res) => {
  const url = req.body.url;
  if (url !== null) {
    const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
    if (typeof url !== 'string' || !url.startsWith(prefix) || url.length > 500) throw new AppError('Image invalide', 400);
  }
  await db.none('UPDATE users SET avatar = $1 WHERE id = $2', [url, req.user.userId]);
  res.json({ success: true, data: { avatar: url } });
}));

router.put('/me', verifyToken, asyncHandler(async (req, res) => {
  const firstName = String(req.body.firstName || '').trim().slice(0, 50);
  const lastName = String(req.body.lastName || '').trim().slice(0, 50) || null;
  if (!firstName) throw new AppError('Prénom requis', 400);
  await db.none('UPDATE users SET first_name = $1, last_name = $2 WHERE id = $3', [firstName, lastName, req.user.userId]);
  res.json({ success: true, data: { firstName, lastName } });
}));

// Recherche de contacts (min. 2 caracteres) : champs publics uniquement
router.get('/search', verifyToken, asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ success: true, data: [] });
  const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
  const rows = await db.manyOrNone(
    `SELECT id, first_name as "firstName", last_name as "lastName", avatar FROM users
     WHERE id <> $1 AND (first_name ILIKE $2 OR last_name ILIKE $2) ORDER BY first_name LIMIT 20`,
    [req.user.userId, like]
  );
  res.json({ success: true, data: rows });
}));

// Get user profile
router.get('/:userId', asyncHandler(async (req, res, next) => {
  const user = await db.oneOrNone(
    'SELECT id, first_name as "firstName", last_name as "lastName", avatar, is_verified as "isVerified" FROM users WHERE id = $1',
    [req.params.userId]
  );

  if (!user) {
    throw new AppError('User not found', 404);
  }

  res.json({ success: true, data: { user } });
}));

// Update user profile (uniquement son propre profil)
router.put('/:userId', verifyToken, asyncHandler(async (req, res, next) => {
  if (parseInt(req.params.userId) !== req.user.userId) {
    throw new AppError('Non autorise a modifier ce profil', 403);
  }

  const { firstName, lastName, phone, country, avatar } = req.body;

  const user = await db.one(
    `UPDATE users SET first_name = $1, last_name = $2, phone = $3, country = $4, avatar = $5
     WHERE id = $6
     RETURNING id, first_name as "firstName", last_name as "lastName", email, phone, country, avatar`,
    [firstName, lastName, phone, country, avatar, req.params.userId]
  );

  res.json({ success: true, message: 'Profile updated', data: { user } });
}));

export default router;
