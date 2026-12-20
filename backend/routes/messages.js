import express from 'express';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { verifyToken } from '../middleware/auth.js';
import db from '../config/database.js';
import { checkReservedContent, isEditable } from '../utils/chatContent.js';
import { reactionsFor } from '../services/reactions.js';
import { canMessage, NOT_CONTACT_MSG } from '../services/contacts.js';
import { pushTo, preview } from '../services/push.js';

const router = express.Router();

// Lister les conversations
router.get('/conversations', verifyToken, asyncHandler(async (req, res) => {
  const userId = req.user.userId;
  const conversations = await db.manyOrNone(`
    SELECT DISTINCT ON (other_user)
      CASE WHEN sender_id = $1 THEN receiver_id ELSE sender_id END as other_user,
      CASE WHEN m.deleted_at IS NOT NULL THEN NULL WHEN m.content LIKE 'data:image%' OR m.content LIKE 'https://res.cloudinary.com/%/image/upload/%' THEN 'data:image' WHEN m.content LIKE 'data:audio%' THEN 'data:audio' WHEN m.content LIKE '::sticker::%' THEN '::sticker::' ELSE LEFT(m.content, 120) END as last_message,
      m.created_at as last_time,
      m.is_read,
      u.first_name,
      u.last_name,
      u.avatar,
      (SELECT COUNT(*)::int FROM messages x WHERE x.sender_id = u.id AND x.receiver_id = $1 AND x.is_read = false AND x.deleted_at IS NULL) as unread
    FROM messages m
    JOIN users u ON u.id = CASE WHEN m.sender_id = $1 THEN m.receiver_id ELSE m.sender_id END
    WHERE m.sender_id = $1 OR m.receiver_id = $1
    ORDER BY other_user, m.created_at DESC
  `, [userId]);
  conversations.sort((a, b) => new Date(b.last_time) - new Date(a.last_time));
  res.json({ success: true, data: conversations });
}));

// Charger messages d'une conversation
router.get('/:otherId', verifyToken, asyncHandler(async (req, res) => {
  const userId = req.user.userId;
  const otherId = parseInt(req.params.otherId);
  const meRow = await db.one('SELECT read_receipts FROM users WHERE id = $1', [userId]);
  const myPref = meRow.read_receipts !== false;
  const rows0 = await db.manyOrNone(`
    SELECT m.id, m.sender_id, m.receiver_id,
           CASE WHEN m.deleted_at IS NOT NULL THEN NULL ELSE m.content END as content,
           m.is_read, m.seen_at, m.created_at, m.deleted_at, m.edited_at, m.meta,
           u.first_name as sender_name
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE (m.sender_id = $1 AND m.receiver_id = $2)
       OR (m.sender_id = $2 AND m.receiver_id = $1)
    ORDER BY m.created_at DESC LIMIT 300
  `, [userId, otherId]);
  // « lu » seulement si les deux personnes ont gardé les confirmations de lecture activées
  const rx = await reactionsFor('dm', rows0.map(m => m.id), userId);
  const msgs = rows0.map(m => ({ ...(m.sender_id === userId ? { ...m, is_read: !!m.seen_at && myPref } : m), reactions: rx.get(m.id) || [] }));
  msgs.reverse();
  const lite = req.query.lite === '1'; // prélecture hors-ligne : ne marque rien comme lu, médias lourds remplacés par un repère
  if (!lite) {
    const done = await db.result(
      `UPDATE messages SET is_read = true, seen_at = CASE WHEN $3::boolean THEN COALESCE(seen_at, NOW()) ELSE seen_at END
       WHERE receiver_id = $1 AND sender_id = $2 AND is_read = false`, [userId, otherId, myPref]);
    const ioR = req.app.get('io');
    if (done.rowCount > 0 && myPref && ioR) ioR.to(`user-${otherId}`).emit('messages-read', { by: userId });
  }
  res.json({ success: true, data: lite ? msgs.map(m => (m.content && m.content.length > 20000 ? { ...m, content: 'data:media' } : m)) : msgs });
}));

// Envoyer un message
router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const senderId = req.user.userId;
  const { content } = req.body;
  const receiver_id = Number(req.body.receiver_id);
  if (!Number.isInteger(receiver_id) || receiver_id < 1 || typeof content !== 'string' || !content.trim()) {
    throw new AppError('Destinataire et contenu requis', 400);
  }
  if (receiver_id === senderId) throw new AppError('Destinataire invalide', 400);
  if (content.length > 8000000) throw new AppError('Message trop volumineux', 413);
  const bad = checkReservedContent(content);
  if (bad) throw new AppError(bad, 400);
  const receiver = await db.oneOrNone('SELECT id FROM users WHERE id = $1', [receiver_id]);
  if (!receiver) throw new AppError('Destinataire introuvable', 404);
  const perm = await canMessage(senderId, receiver_id);
  if (!perm.ok) throw new AppError(perm.reason === 'blocked' ? 'Tu ne peux pas écrire à cette personne' : NOT_CONTACT_MSG, 403);

  const msg = await db.one(`
    INSERT INTO messages (sender_id, receiver_id, content, created_at)
    VALUES ($1, $2, $3, NOW()) RETURNING *
  `, [senderId, receiver_id, content]);

  const ioMain = req.app.get('io');
  if (ioMain) {
    ioMain.to(`user-${receiver_id}`).emit('message', {
      id: msg.id, sender_id: senderId, recipientId: receiver_id, content, created_at: msg.created_at
    });
  }

  // Notification push (si le destinataire n'a pas mis cette discussion en silencieux)
  (async () => {
    const muted = await db.oneOrNone("SELECT 1 AS m FROM chat_prefs WHERE user_id = $1 AND kind = 'dm' AND target_id = $2 AND muted", [receiver_id, senderId]);
    if (muted) return;
    const me = await db.one('SELECT first_name FROM users WHERE id = $1', [senderId]);
    const nSame = (await db.one('SELECT COUNT(*)::int AS n FROM messages WHERE sender_id = $1 AND receiver_id = $2 AND is_read = false AND deleted_at IS NULL', [senderId, receiver_id]).catch(() => ({ n: 1 }))).n;
    await pushTo(receiver_id, { title: me.first_name, body: nSame > 1 ? `${nSame} nouveaux messages · ${preview(content)}` : preview(content), tag: 'dm-' + senderId, url: '/?chat=' + senderId, kind: 'dm' });
  })().catch(() => {});

  // Si le destinataire est un vendeur avec un message de bienvenue configure,
  // et que c'est la toute premiere fois que cet acheteur lui ecrit, on insere
  // automatiquement la reponse de bienvenue juste apres (one-shot, jamais repete).
  try {
    const shop = await db.oneOrNone(
      `SELECT id, slug, welcome_message as "welcomeMessage" FROM shops WHERE user_id = $1`,
      [receiver_id]
    );

    if (shop && shop.welcomeMessage) {
      const priorCount = await db.one(
        `SELECT COUNT(*) as count FROM messages WHERE sender_id = $1 AND receiver_id = $2`,
        [senderId, receiver_id]
      );

      if (parseInt(priorCount.count) === 1) {
        // Ce message qu'on vient d'inserer est le premier de cet acheteur vers ce vendeur
        const shopLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/boutique.html?slug=${shop.slug}`;
        const welcomeText = shop.welcomeMessage.replace(/\{lien_boutique\}/g, shopLink);

        const welcomeMsg = await db.one(
          `INSERT INTO messages (sender_id, receiver_id, content, created_at)
           VALUES ($1, $2, $3, NOW()) RETURNING *`,
          [receiver_id, senderId, welcomeText]
        );

        // Emission socket pour un affichage instantane chez l'acheteur (le frontend
        // n'a personne pour emettre ce message, contrairement a un envoi manuel classique)
        const io = req.app.get('io');
        if (io) {
          io.to(`user-${senderId}`).emit('message', {
            sender_id: receiver_id,
            recipientId: senderId,
            content: welcomeText,
            created_at: welcomeMsg.created_at
          });
        }
      }
    }
  } catch (e) {
    // Le message de bienvenue ne doit jamais faire echouer l'envoi du message original
    console.error('Erreur message de bienvenue automatique:', e);
  }

  res.status(201).json({ success: true, data: msg });
}));

// Modifier un message (texte uniquement, et uniquement le sien)
router.put('/:messageId', verifyToken, asyncHandler(async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) throw new AppError('Contenu requis', 400);
  if (String(content).startsWith('::')) throw new AppError('Message invalide', 400);

  const existing = await db.oneOrNone(
    `SELECT * FROM messages WHERE id = $1 AND sender_id = $2`,
    [req.params.messageId, req.user.userId]
  );
  if (!existing) throw new AppError('Message introuvable ou non autorise', 403);
  if (existing.deleted_at) throw new AppError('Impossible de modifier un message supprime', 400);
  if (!isEditable(existing.content)) {
    throw new AppError('Impossible de modifier un message vocal, une photo ou un sticker', 400);
  }

  const msg = await db.one(
    `UPDATE messages SET content = $1, edited_at = NOW() WHERE id = $2 RETURNING *`,
    [content.trim(), req.params.messageId]
  );

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${existing.receiver_id}`).emit('message-edited', {
      messageId: msg.id, content: msg.content, editedAt: msg.edited_at,
      sender_id: existing.sender_id, recipientId: existing.receiver_id
    });
  }

  res.json({ success: true, data: msg });
}));

// Supprimer un message (suppression douce, uniquement le sien) : le contenu
// original n'est jamais renvoye au destinataire une fois supprime.
router.delete('/:messageId', verifyToken, asyncHandler(async (req, res) => {
  const existing = await db.oneOrNone(
    `SELECT * FROM messages WHERE id = $1 AND sender_id = $2`,
    [req.params.messageId, req.user.userId]
  );
  if (!existing) throw new AppError('Message introuvable ou non autorise', 403);
  if (existing.deleted_at) throw new AppError('Message deja supprime', 400);

  await db.none(`UPDATE messages SET deleted_at = NOW() WHERE id = $1`, [req.params.messageId]);

  const io = req.app.get('io');
  if (io) {
    io.to(`user-${existing.receiver_id}`).emit('message-deleted', {
      messageId: existing.id, sender_id: existing.sender_id, recipientId: existing.receiver_id
    });
  }

  res.json({ success: true, message: 'Message supprime' });
}));

// Nombre de messages non lus
router.get('/unread/count', verifyToken, asyncHandler(async (req, res) => {
  const userId = req.user.userId;
  const result = await db.one(`SELECT COUNT(*) as count FROM messages WHERE receiver_id = $1 AND is_read = false`, [userId]);
  res.json({ success: true, data: { count: parseInt(result.count) } });
}));

export default router;