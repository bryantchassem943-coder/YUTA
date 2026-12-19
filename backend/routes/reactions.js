import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';
import { validEmoji } from '../utils/chatContent.js';
import { reactionsFor } from '../services/reactions.js';

const router = express.Router();

// Réagir à un message avec un emoji (même emoji une 2e fois = retirer ; autre emoji = remplacer).
// Corps : { kind: 'dm' | 'group', messageId, emoji }  (emoji null = retirer)
router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const uid = req.user.userId, kind = req.body.kind, mid = Number(req.body.messageId), emoji = req.body.emoji;
  if (!['dm', 'group'].includes(kind) || !Number.isInteger(mid) || mid < 1) throw new AppError('Réaction invalide', 400);
  if (emoji !== null && !validEmoji(emoji)) throw new AppError('Emoji invalide', 400);

  let audience = [], gid = null;
  if (kind === 'dm') {
    const m = await db.oneOrNone('SELECT sender_id, receiver_id FROM messages WHERE id = $1 AND deleted_at IS NULL', [mid]);
    if (!m || (m.sender_id !== uid && m.receiver_id !== uid)) throw new AppError('Message introuvable', 404);
    audience = [m.sender_id === uid ? m.receiver_id : m.sender_id];
  } else {
    const m = await db.oneOrNone(
      `SELECT g.group_id FROM group_messages g JOIN group_members gm ON gm.group_id = g.group_id AND gm.user_id = $2
       WHERE g.id = $1 AND g.deleted_at IS NULL`, [mid, uid]);
    if (!m) throw new AppError('Message introuvable', 404);
    gid = m.group_id;
    audience = (await db.manyOrNone('SELECT user_id FROM group_members WHERE group_id = $1 AND user_id <> $2', [gid, uid])).map(r => r.user_id);
  }

  const cur = await db.oneOrNone('SELECT emoji FROM message_reactions WHERE kind = $1 AND message_id = $2 AND user_id = $3', [kind, mid, uid]);
  if (emoji === null || (cur && cur.emoji === emoji)) {
    await db.none('DELETE FROM message_reactions WHERE kind = $1 AND message_id = $2 AND user_id = $3', [kind, mid, uid]);
  } else {
    await db.none(
      `INSERT INTO message_reactions (kind, message_id, user_id, emoji) VALUES ($1, $2, $3, $4)
       ON CONFLICT (kind, message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, created_at = NOW()`, [kind, mid, uid, emoji]);
  }

  const io = req.app.get('io');
  if (io) audience.forEach(a => io.to(`user-${a}`).emit(kind === 'dm' ? 'message' : 'group-message', kind === 'dm' ? { sender_id: uid, reaction: true, messageId: mid } : { groupId: gid, sender_id: uid, reaction: true, messageId: mid }));
  const rx = await reactionsFor(kind, [mid], uid);
  res.json({ success: true, data: { reactions: rx.get(mid) || [] } });
}));

export default router;
