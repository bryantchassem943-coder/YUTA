import express from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { verifyToken } from '../middleware/auth.js';
import db from '../config/database.js';
import { normalizePhone } from '../utils/validators.js';
import { addContactPair, inviteCode, parseInvite } from '../services/contacts.js';
import { pushTo } from '../services/push.js';

const router = express.Router();
const PUB = 'u.id, u.first_name AS "firstName", u.last_name AS "lastName", u.avatar';
const byUser = rateLimit({ windowMs: 60 * 60 * 1000, max: 40, keyGenerator: req => 'u' + (req.user && req.user.userId),
  message: { success: false, message: 'Trop de recherches de numéros, réessaie dans une heure' } });
const emit = (req, uid, ev, data) => { const io = req.app.get('io'); if (io) io.to(`user-${uid}`).emit(ev, data); };

// Mes contacts + invitations reçues en attente
router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const me = req.user.userId;
  const contacts = await db.manyOrNone(`SELECT ${PUB} FROM contacts c JOIN users u ON u.id = c.contact_id WHERE c.user_id = $1 ORDER BY u.first_name LIMIT 500`, [me]);
  const requests = await db.manyOrNone(
    `SELECT r.id AS "requestId", r.note, r.created_at AS "createdAt", ${PUB} FROM contact_requests r JOIN users u ON u.id = r.from_id
     WHERE r.to_id = $1 AND r.status = 'pending' ORDER BY r.created_at DESC LIMIT 50`, [me]);
  // Invitations que j'ai envoyées et qui ont été acceptées (7 derniers jours)
  const accepted = await db.manyOrNone(
    `SELECT r.id AS "requestId", r.answered_at AS "answeredAt", ${PUB} FROM contact_requests r JOIN users u ON u.id = r.to_id
     WHERE r.from_id = $1 AND r.status = 'accepted' AND r.answered_at > NOW() - INTERVAL '7 days' ORDER BY r.answered_at DESC LIMIT 10`, [me]);
  res.json({ success: true, data: { contacts, requests, accepted } });
}));

// Annuaire : personnes qui ont choisi d'être trouvées, et vendeurs
router.get('/people', verifyToken, asyncHandler(async (req, res) => {
  const me = req.user.userId, q = String(req.query.q || '').trim().slice(0, 40).replace(/[\\%_]/g, m => '\\' + m);
  if (q.length > 0 && q.length < 3) return res.json({ success: true, data: [] });
  const rows = await db.manyOrNone(
    `SELECT ${PUB}, EXISTS (SELECT 1 FROM shops s WHERE s.user_id = u.id) AS seller,
            EXISTS (SELECT 1 FROM contacts c WHERE c.user_id = $1 AND c.contact_id = u.id) AS contact,
            EXISTS (SELECT 1 FROM contact_requests r WHERE r.from_id = $1 AND r.to_id = u.id AND r.status = 'pending') AS pending,
            (u.dm_policy = 'everyone') AS open
       FROM users u
      WHERE u.id <> $1
        AND (u.discoverable = true OR EXISTS (SELECT 1 FROM shops s WHERE s.user_id = u.id))
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = $1) OR (b.blocker_id = $1 AND b.blocked_id = u.id))
        AND ($2 = '' OR (u.first_name || ' ' || COALESCE(u.last_name, '')) ILIKE '%' || $2 || '%')
      ORDER BY u.id DESC LIMIT 40`, [me, q]);
  res.json({ success: true, data: rows.map(r => ({ ...r, canWrite: r.contact || r.seller || r.open })) });
}));

// Ajouter quelqu'un avec son numéro : connaître le numéro suffit
router.post('/by-phone', verifyToken, byUser, asyncHandler(async (req, res) => {
  const me = req.user.userId, phone = normalizePhone(req.body.phone);
  if (!phone) throw new AppError('Numéro invalide : utilise le format international (ex. +237690000000)', 400);
  const u = await db.oneOrNone(
    `SELECT ${PUB} FROM users u WHERE u.phone = $1 AND u.id <> $2
       AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = u.id AND b.blocked_id = $2)`, [phone, me]);
  if (!u) throw new AppError('Aucun compte avec ce numéro', 404);
  await db.none('INSERT INTO contacts (user_id, contact_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [me, u.id]);
  res.json({ success: true, data: u });
}));

// Envoyer une invitation à quelqu'un qu'on a vu (créateur, membre de groupe…)
router.post('/requests', verifyToken, asyncHandler(async (req, res) => {
  const me = req.user.userId, to = Number(req.body.userId);
  const note = String(req.body.note || '').trim().slice(0, 200) || null;
  if (!Number.isInteger(to) || to < 1 || to === me) throw new AppError('Personne invalide', 400);
  const target = await db.oneOrNone(`SELECT ${PUB} FROM users u WHERE u.id = $1`, [to]);
  if (!target) throw new AppError('Personne introuvable', 404);
  if (await db.oneOrNone('SELECT 1 AS ok FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [to, me])) throw new AppError('Invitation impossible', 403);
  if (await db.oneOrNone('SELECT 1 AS ok FROM contacts WHERE (user_id = $1 AND contact_id = $2) OR (user_id = $2 AND contact_id = $1)', [me, to]))
    return res.json({ success: true, data: { status: 'contact', user: target } });
  // Elle m'avait déjà invité : l'invitation croisée vaut acceptation
  const back = await db.oneOrNone("SELECT id FROM contact_requests WHERE from_id = $1 AND to_id = $2 AND status = 'pending'", [to, me]);
  if (back) {
    await db.none("UPDATE contact_requests SET status = 'accepted', answered_at = NOW() WHERE id = $1", [back.id]);
    await addContactPair(me, to);
    return res.json({ success: true, data: { status: 'contact', user: target } });
  }
  const old = await db.oneOrNone('SELECT id, status FROM contact_requests WHERE from_id = $1 AND to_id = $2', [me, to]);
  if (old && old.status === 'pending') return res.json({ success: true, data: { status: 'pending', user: target } });
  if (old && old.status === 'declined') throw new AppError('Cette personne n’a pas accepté ton invitation', 403);
  const { n } = await db.one("SELECT COUNT(*)::int AS n FROM contact_requests WHERE from_id = $1 AND created_at > NOW() - INTERVAL '24 hours'", [me]);
  if (n >= 20) throw new AppError('Limite de 20 invitations par jour atteinte', 429);
  await db.none('INSERT INTO contact_requests (from_id, to_id, note) VALUES ($1, $2, $3)', [me, to, note]);
  const meRow = await db.one('SELECT first_name FROM users WHERE id = $1', [me]);
  emit(req, to, 'contact-request', { from: me });
  pushTo(to, { title: 'Nouvelle invitation', body: `${meRow.first_name} veut discuter avec toi`, tag: 'invite', url: '/?tab=chats' }).catch(() => {});
  res.status(201).json({ success: true, data: { status: 'pending', user: target } });
}));

// Accepter ou refuser (ou bloquer) une invitation reçue
router.put('/requests/:id', verifyToken, asyncHandler(async (req, res) => {
  const me = req.user.userId, id = Number(req.params.id) || 0, action = req.body.action;
  if (!['accept', 'decline', 'block'].includes(action)) throw new AppError('Action invalide', 400);
  const r = await db.oneOrNone("SELECT id, from_id FROM contact_requests WHERE id = $1 AND to_id = $2 AND status = 'pending'", [id, me]);
  if (!r) throw new AppError('Invitation introuvable', 404);
  if (action === 'accept') {
    await db.none("UPDATE contact_requests SET status = 'accepted', answered_at = NOW() WHERE id = $1", [id]);
    await addContactPair(me, r.from_id);
    const meRow = await db.one('SELECT first_name FROM users WHERE id = $1', [me]);
    emit(req, r.from_id, 'contact-accepted', { by: me });
    pushTo(r.from_id, { title: 'Invitation acceptée', body: `${meRow.first_name} a accepté ton invitation. Vous pouvez maintenant discuter`, tag: 'invite', url: '/?tab=chats' }).catch(() => {});
  } else {
    await db.none("UPDATE contact_requests SET status = 'declined', answered_at = NOW() WHERE id = $1", [id]);
    if (action === 'block') await db.none('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [me, r.from_id]);
  }
  res.json({ success: true });
}));

router.post('/block', verifyToken, asyncHandler(async (req, res) => {
  const me = req.user.userId, other = Number(req.body.userId);
  if (!Number.isInteger(other) || other < 1 || other === me) throw new AppError('Personne invalide', 400);
  await db.none('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [me, other]);
  res.json({ success: true });
}));
router.delete('/block/:id', verifyToken, asyncHandler(async (req, res) => {
  await db.none('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [req.user.userId, Number(req.params.id) || 0]);
  res.json({ success: true });
}));

// Mon lien d'invitation (signé) ; la personne qui l'ouvre devient automatiquement contact
router.get('/invite-code', verifyToken, asyncHandler(async (req, res) => {
  res.json({ success: true, data: { code: inviteCode(req.user.userId) } });
}));
router.get('/invite/:code', asyncHandler(async (req, res) => {
  const id = parseInvite(req.params.code);
  const u = id && await db.oneOrNone('SELECT id, first_name AS "firstName", last_name AS "lastName", avatar FROM users WHERE id = $1', [id]);
  if (!u) throw new AppError('Lien d’invitation invalide', 404);
  res.json({ success: true, data: u });
}));
router.post('/redeem', verifyToken, asyncHandler(async (req, res) => {
  const id = parseInvite(req.body.code), me = req.user.userId;
  if (!id || id === me) throw new AppError('Lien d’invitation invalide', 400);
  const u = await db.oneOrNone('SELECT id, first_name AS "firstName", last_name AS "lastName", avatar FROM users WHERE id = $1', [id]);
  if (!u) throw new AppError('Lien d’invitation invalide', 404);
  await addContactPair(me, id);
  res.json({ success: true, data: u });
}));

export default router;
