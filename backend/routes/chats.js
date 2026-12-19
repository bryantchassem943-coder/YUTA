import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();
const MAX_PINNED = 3;

// Réglages de mes discussions (épinglée, archivée, favorite, silencieuse) : seules les lignes non standard sont renvoyées
router.get('/prefs', verifyToken, asyncHandler(async (req, res) => {
  const rows = await db.manyOrNone(
    `SELECT kind, target_id AS id, pinned_at AS "pinnedAt", archived, favorite, muted FROM chat_prefs WHERE user_id = $1`, [req.user.userId]);
  res.json({ success: true, data: rows });
}));

// Corps : { kind: 'dm' | 'group' | 'ai', id, pinned?, archived?, favorite?, muted? }
router.put('/prefs', verifyToken, asyncHandler(async (req, res) => {
  const uid = req.user.userId, kind = req.body.kind, id = Number(req.body.id);
  if (!['dm', 'group', 'ai'].includes(kind) || !Number.isInteger(id) || id < 0 || (kind !== 'ai' && id < 1) || (kind === 'ai' && id !== 0)) throw new AppError('Discussion invalide', 400);
  if (kind === 'dm' && (id === uid || !(await db.oneOrNone('SELECT 1 FROM users WHERE id = $1', [id])))) throw new AppError('Discussion introuvable', 404);
  if (kind === 'group' && !(await db.oneOrNone('SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2', [id, uid]))) throw new AppError('Groupe introuvable', 404);
  const bool = k => (typeof req.body[k] === 'boolean' ? req.body[k] : null);
  const pinned = bool('pinned'), archived = bool('archived'), favorite = bool('favorite'), muted = bool('muted');

  await db.tx(async t => {
    if (pinned === true) {
      const cur = await t.oneOrNone('SELECT pinned_at FROM chat_prefs WHERE user_id = $1 AND kind = $2 AND target_id = $3', [uid, kind, id]);
      if (!cur || !cur.pinned_at) {
        const { n } = await t.one('SELECT COUNT(*)::int AS n FROM chat_prefs WHERE user_id = $1 AND pinned_at IS NOT NULL', [uid]);
        if (n >= MAX_PINNED) throw new AppError(`Tu peux épingler ${MAX_PINNED} discussions au maximum`, 400);
      }
    }
    await t.none(
      `INSERT INTO chat_prefs (user_id, kind, target_id, pinned_at, archived, favorite, muted)
       VALUES ($1, $2, $3, CASE WHEN $4::boolean IS TRUE THEN NOW() END, COALESCE($5::boolean, false), COALESCE($6::boolean, false), COALESCE($7::boolean, false))
       ON CONFLICT (user_id, kind, target_id) DO UPDATE SET
         pinned_at = CASE WHEN $4::boolean IS NULL THEN chat_prefs.pinned_at WHEN $4::boolean THEN COALESCE(chat_prefs.pinned_at, NOW()) ELSE NULL END,
         archived  = COALESCE($5::boolean, chat_prefs.archived),
         favorite  = COALESCE($6::boolean, chat_prefs.favorite),
         muted     = COALESCE($7::boolean, chat_prefs.muted)`,
      [uid, kind, id, pinned, archived, favorite, muted]);
    // Ligne revenue aux valeurs par défaut : on la supprime
    await t.none('DELETE FROM chat_prefs WHERE user_id = $1 AND kind = $2 AND target_id = $3 AND pinned_at IS NULL AND NOT archived AND NOT favorite AND NOT muted', [uid, kind, id]);
  });
  res.json({ success: true });
}));

export default router;
