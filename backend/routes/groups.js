import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import crypto from 'crypto';
import db from '../config/database.js';
import { checkReservedContent } from '../utils/chatContent.js';
import { reactionsFor } from '../services/reactions.js';
import { pushTo, preview } from '../services/push.js';

const router = express.Router();
const MAX_MEMBERS = 100;
const idOf = v => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };

// Personnes avec qui j'ai déjà échangé : seules celles-ci peuvent être ajoutées à un groupe (anti-spam)
async function contactsOf(uid) {
  const rows = await db.manyOrNone(
    `SELECT contact_id AS id FROM contacts WHERE user_id = $1
     UNION SELECT user_id FROM contacts WHERE contact_id = $1
     UNION SELECT DISTINCT CASE WHEN sender_id = $1 THEN receiver_id ELSE sender_id END FROM messages WHERE sender_id = $1 OR receiver_id = $1`, [uid]);
  return new Set(rows.map(r => r.id));
}
async function roleOf(gid, uid) {
  const r = await db.oneOrNone('SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2', [gid, uid]);
  return r ? r.role : null;
}
async function mustBeMember(gid, uid) {
  const role = await roleOf(gid, uid);
  if (!role) throw new AppError('Groupe introuvable', 404);
  return role;
}
async function notify(req, gid, payload) {
  const io = req.app.get('io');
  if (!io) return;
  const ms = await db.manyOrNone('SELECT user_id FROM group_members WHERE group_id = $1', [gid]);
  ms.forEach(m => io.to(`user-${m.user_id}`).emit('group-message', { groupId: gid, ...payload }));
}
function validIds(list, self) {
  const ids = [...new Set((Array.isArray(list) ? list : []).map(idOf).filter(Boolean))].filter(i => i !== self);
  return ids;
}

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const uid = req.user.userId;
  const name = String(req.body.name || '').trim().slice(0, 60);
  const ids = validIds(req.body.memberIds, uid);
  if (!name) throw new AppError('Nom du groupe requis', 400);
  if (!ids.length || ids.length >= MAX_MEMBERS) throw new AppError(`Choisis entre 1 et ${MAX_MEMBERS - 1} personnes`, 400);
  const contacts = await contactsOf(uid);
  if (!ids.every(i => contacts.has(i))) throw new AppError('Tu ne peux ajouter que des personnes avec qui tu as déjà discuté', 400);
  const gid = await db.tx(async t => {
    const g = await t.one('INSERT INTO chat_groups (name, created_by) VALUES ($1, $2) RETURNING id', [name, uid]);
    await t.none('INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)', [g.id, uid, 'admin']);
    for (const i of ids) await t.none('INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)', [g.id, i, 'member']);
    return g.id;
  });
  await notify(req, gid, {});
  res.status(201).json({ success: true, data: { id: gid } });
}));

// ----- Invitation par lien : un nouvel utilisateur crée son compte puis entre directement dans le groupe -----
const newCode = () => crypto.randomBytes(9).toString('base64url');
const codeOk = c => typeof c === 'string' && /^[A-Za-z0-9_-]{8,32}$/.test(c);

// Aperçu public (sans connexion) pour afficher « X t'invite à rejoindre le groupe Y » avant la création du compte
router.get('/join/:code', asyncHandler(async (req, res) => {
  if (!codeOk(req.params.code)) throw new AppError('Lien d\'invitation invalide', 404);
  const g = await db.oneOrNone(
    `SELECT g.id, g.name, (SELECT COUNT(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount"
     FROM chat_groups g WHERE g.invite_code = $1`, [req.params.code]);
  if (!g) throw new AppError('Ce lien d\'invitation n\'est plus valide', 404);
  res.json({ success: true, data: { name: g.name, memberCount: g.memberCount } });
}));

router.post('/join/:code', verifyToken, asyncHandler(async (req, res) => {
  const uid = req.user.userId;
  if (!codeOk(req.params.code)) throw new AppError('Lien d\'invitation invalide', 404);
  const g = await db.oneOrNone('SELECT id, name FROM chat_groups WHERE invite_code = $1', [req.params.code]);
  if (!g) throw new AppError('Ce lien d\'invitation n\'est plus valide', 404);
  if (!(await roleOf(g.id, uid))) {
    const { n } = await db.one('SELECT COUNT(*)::int AS n FROM group_members WHERE group_id = $1', [g.id]);
    if (n >= MAX_MEMBERS) throw new AppError(`Ce groupe est complet (${MAX_MEMBERS} membres)`, 400);
    await db.none('INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [g.id, uid, 'member']);
    await notify(req, g.id, {});
  }
  res.json({ success: true, data: { id: g.id, name: g.name } });
}));

// Créer ou régénérer le lien (administrateurs) : l'ancien lien cesse de fonctionner
router.post('/:id/invite-link', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id);
  if (!gid) throw new AppError('Groupe invalide', 400);
  if ((await mustBeMember(gid, req.user.userId)) !== 'admin') throw new AppError('Réservé aux administrateurs', 403);
  const cur = await db.one('SELECT invite_code FROM chat_groups WHERE id = $1', [gid]);
  const code = cur.invite_code && req.body.reset !== true ? cur.invite_code : newCode();
  if (code !== cur.invite_code) await db.none('UPDATE chat_groups SET invite_code = $1 WHERE id = $2', [code, gid]);
  res.json({ success: true, data: { code } });
}));

router.delete('/:id/invite-link', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id);
  if (!gid) throw new AppError('Groupe invalide', 400);
  if ((await mustBeMember(gid, req.user.userId)) !== 'admin') throw new AppError('Réservé aux administrateurs', 403);
  await db.none('UPDATE chat_groups SET invite_code = NULL WHERE id = $1', [gid]);
  res.json({ success: true });
}));

router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const rows = await db.manyOrNone(
    `SELECT g.id, g.name, g.avatar, gm.role,
       (SELECT COUNT(*)::int FROM group_members x WHERE x.group_id = g.id) AS "memberCount",
       (SELECT CASE WHEN m.deleted_at IS NOT NULL THEN '::deleted::' WHEN m.content LIKE 'data:image%' OR m.content LIKE 'https://res.cloudinary.com/%/image/upload/%' THEN 'data:image'
                    WHEN m.content LIKE 'data:audio%' THEN 'data:audio' WHEN m.content LIKE '::sticker::%' THEN '::sticker::' ELSE LEFT(m.content, 120) END
          FROM group_messages m WHERE m.group_id = g.id ORDER BY m.created_at DESC LIMIT 1) AS "lastMessage",
       COALESCE((SELECT m.created_at FROM group_messages m WHERE m.group_id = g.id ORDER BY m.created_at DESC LIMIT 1), g.created_at) AS "lastTime",
       (SELECT COUNT(*)::int FROM group_messages m WHERE m.group_id = g.id AND m.sender_id <> $1 AND m.deleted_at IS NULL AND m.created_at > gm.last_read_at) AS unread
     FROM chat_groups g JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = $1
     ORDER BY "lastTime" DESC`, [req.user.userId]);
  res.json({ success: true, data: rows });
}));

router.get('/:id', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id);
  if (!gid) throw new AppError('Groupe invalide', 400);
  const role = await mustBeMember(gid, req.user.userId);
  const g = await db.one('SELECT id, name, avatar, invite_code AS "inviteCode" FROM chat_groups WHERE id = $1', [gid]);
  if (role !== 'admin') g.inviteCode = null;
  const members = await db.manyOrNone(
    `SELECT u.id, u.first_name AS "firstName", u.last_name AS "lastName", u.avatar, gm.role
     FROM group_members gm JOIN users u ON u.id = gm.user_id WHERE gm.group_id = $1 ORDER BY gm.role, u.first_name`, [gid]);
  res.json({ success: true, data: { ...g, myRole: role, members } });
}));

router.put('/:id', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id);
  const name = String(req.body.name || '').trim().slice(0, 60);
  if (!gid || !name) throw new AppError('Nom requis', 400);
  if ((await mustBeMember(gid, req.user.userId)) !== 'admin') throw new AppError('Réservé aux administrateurs', 403);
  await db.none('UPDATE chat_groups SET name = $1 WHERE id = $2', [name, gid]);
  await notify(req, gid, {});
  res.json({ success: true });
}));

// Photo de groupe (administrateurs) : l'image est envoyée à Cloudinary, on enregistre seulement son adresse
router.put('/:id/avatar', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id);
  if (!gid) throw new AppError('Groupe invalide', 400);
  if ((await mustBeMember(gid, req.user.userId)) !== 'admin') throw new AppError('Réservé aux administrateurs', 403);
  const url = req.body.url;
  if (url !== null) {
    const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/`;
    if (typeof url !== 'string' || !url.startsWith(prefix) || url.length > 500) throw new AppError('Image invalide', 400);
  }
  await db.none('UPDATE chat_groups SET avatar = $1 WHERE id = $2', [url, gid]);
  await notify(req, gid, {});
  res.json({ success: true, data: { avatar: url } });
}));

router.get('/:id/messages', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id);
  if (!gid) throw new AppError('Groupe invalide', 400);
  await mustBeMember(gid, req.user.userId);
  const rows = await db.manyOrNone(
    `SELECT m.id, m.sender_id, CASE WHEN m.deleted_at IS NOT NULL THEN NULL ELSE m.content END AS content,
            m.created_at, u.first_name AS "senderName"
     FROM group_messages m LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.group_id = $1 ORDER BY m.created_at DESC LIMIT 200`, [gid]);
  const rx = await reactionsFor('group', rows.map(m => m.id), req.user.userId);
  rows.forEach(m => { m.reactions = rx.get(m.id) || []; });
  const lite = req.query.lite === '1';
  if (!lite) await db.none('UPDATE group_members SET last_read_at = NOW() WHERE group_id = $1 AND user_id = $2', [gid, req.user.userId]);
  const out = rows.reverse();
  res.json({ success: true, data: lite ? out.map(m => (m.content && m.content.length > 20000 ? { ...m, content: 'data:media' } : m)) : out });
}));

router.post('/:id/messages', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id), uid = req.user.userId;
  const content = req.body.content;
  if (!gid) throw new AppError('Groupe invalide', 400);
  if (typeof content !== 'string' || !content.trim()) throw new AppError('Message vide', 400);
  if (content.length > 8000000) throw new AppError('Message trop volumineux', 413);
  const bad = checkReservedContent(content);
  if (bad) throw new AppError(bad, 400);
  await mustBeMember(gid, uid);
  const m = await db.one('INSERT INTO group_messages (group_id, sender_id, content) VALUES ($1, $2, $3) RETURNING id', [gid, uid, content]);
  await db.none('UPDATE group_members SET last_read_at = NOW() WHERE group_id = $1 AND user_id = $2', [gid, uid]);
  await notify(req, gid, { sender_id: uid });
  // Push aux autres membres (sauf ceux qui ont mis le groupe en silencieux)
  (async () => {
    const g = await db.one('SELECT name FROM chat_groups WHERE id = $1', [gid]);
    const me = await db.one('SELECT first_name FROM users WHERE id = $1', [uid]);
    const ms = await db.manyOrNone(
      `SELECT gm.user_id FROM group_members gm WHERE gm.group_id = $1 AND gm.user_id <> $2
         AND NOT EXISTS (SELECT 1 FROM chat_prefs p WHERE p.user_id = gm.user_id AND p.kind = 'group' AND p.target_id = $1 AND p.muted)`, [gid, uid]);
    await Promise.all(ms.map(x => pushTo(x.user_id, { title: g.name, body: `${me.first_name} : ${preview(content)}`, tag: 'g-' + gid, url: '/?group=' + gid, kind: 'group' })));
  })().catch(() => {});
  res.status(201).json({ success: true, data: { id: m.id, sender_id: uid, content, created_at: new Date().toISOString() } });
}));

router.delete('/:id/messages/:mid', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id), mid = idOf(req.params.mid);
  if (!gid || !mid) throw new AppError('Requête invalide', 400);
  const r = await db.oneOrNone('UPDATE group_messages SET deleted_at = NOW() WHERE id = $1 AND group_id = $2 AND sender_id = $3 AND deleted_at IS NULL RETURNING id', [mid, gid, req.user.userId]);
  if (!r) throw new AppError('Message introuvable ou non autorisé', 403);
  await notify(req, gid, {});
  res.json({ success: true });
}));

router.post('/:id/members', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id), uid = req.user.userId;
  if (!gid) throw new AppError('Groupe invalide', 400);
  if ((await mustBeMember(gid, uid)) !== 'admin') throw new AppError('Réservé aux administrateurs', 403);
  const ids = validIds(req.body.userIds, uid);
  if (!ids.length) throw new AppError('Choisis au moins une personne', 400);
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM group_members WHERE group_id = $1', [gid]);
  if (n + ids.length > MAX_MEMBERS) throw new AppError(`Un groupe compte ${MAX_MEMBERS} membres au maximum`, 400);
  const contacts = await contactsOf(uid);
  if (!ids.every(i => contacts.has(i))) throw new AppError('Tu ne peux ajouter que des personnes avec qui tu as déjà discuté', 400);
  for (const i of ids) await db.none('INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [gid, i, 'member']);
  await notify(req, gid, {});
  res.json({ success: true });
}));

router.delete('/:id/members/:userId', verifyToken, asyncHandler(async (req, res) => {
  const gid = idOf(req.params.id), target = idOf(req.params.userId), uid = req.user.userId;
  if (!gid || !target) throw new AppError('Requête invalide', 400);
  const role = await mustBeMember(gid, uid);
  if (target !== uid && role !== 'admin') throw new AppError('Réservé aux administrateurs', 403);
  await notify(req, gid, {}); // avant retrait : le membre retiré est aussi prévenu
  await db.none('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [gid, target]);
  const left = await db.one('SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE role = \'admin\')::int AS admins FROM group_members WHERE group_id = $1', [gid]);
  if (left.n === 0) await db.none('DELETE FROM chat_groups WHERE id = $1', [gid]);
  else if (left.admins === 0) await db.none('UPDATE group_members SET role = \'admin\' WHERE group_id = $1 AND user_id = (SELECT user_id FROM group_members WHERE group_id = $1 ORDER BY joined_at LIMIT 1)', [gid]);
  res.json({ success: true });
}));

export default router;
