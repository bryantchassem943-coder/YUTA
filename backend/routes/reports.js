import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();
const TYPES = ['video', 'comment', 'moment', 'user', 'message', 'product', 'shop'];

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const type = req.body.targetType, id = Number(req.body.targetId);
  const reason = String(req.body.reason || '').trim().slice(0, 300);
  if (!TYPES.includes(type) || !Number.isInteger(id) || id < 1 || !reason) throw new AppError('Signalement invalide', 400);
  await db.none('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ($1, $2, $3, $4)', [req.user.userId, type, id, reason]);
  res.status(201).json({ success: true, message: 'Merci, ton signalement a été transmis' });
}));

export default router;
