import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';
import { pushTo } from '../services/push.js';
import { cloudinarySignature } from '../utils/cloudinary.js';
import { r2Config, r2UploadUrl } from '../utils/r2.js';
import crypto from 'crypto';
import { tagsOf, buildProfile, pickFeed } from '../services/feedRank.js';

const router = express.Router();
const FOLDER = 'lamello_vibes';
const idOf = v => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : null; };
const idList = v => [...new Set(String(v || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))];

// Colonnes d'une publication (vidéo ou photo) vue par la personne $1
const POST = `v.id, v.kind, v.url, v.caption, v.views, v.shares, v.created_at AS "createdAt",
  u.id AS "userId", u.first_name AS "firstName", u.last_name AS "lastName", u.avatar,
  (SELECT COUNT(*)::int FROM video_likes l WHERE l.video_id = v.id) AS likes,
  (SELECT COUNT(*)::int FROM video_comments c WHERE c.video_id = v.id AND c.deleted_at IS NULL) AS comments,
  (SELECT COUNT(*)::int FROM video_favs f WHERE f.video_id = v.id) AS favs,
  EXISTS (SELECT 1 FROM video_likes l WHERE l.video_id = v.id AND l.user_id = $1::int) AS liked,
  EXISTS (SELECT 1 FROM video_favs f WHERE f.video_id = v.id AND f.user_id = $1::int) AS saved,
  EXISTS (SELECT 1 FROM follows fo WHERE fo.follower_id = $1::int AND fo.followed_id = v.user_id) AS following,
  (v.user_id = $1::int) AS mine`;

// Paramètres signés pour envoyer la vidéo ou la photo directement du téléphone vers Cloudinary (le secret reste côté serveur).
router.get('/upload-signature', verifyToken, asyncHandler(async (req, res) => {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME, key = process.env.CLOUDINARY_API_KEY, secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret) throw new AppError('Cloudinary non configuré sur le serveur', 503);
  const image = req.query.type === 'image';
  const folders = { post: 'lamello_posts', sticker: 'lamello_stickers', chat: 'lamello_chat', avatar: 'lamello_avatars' };
  const folder = image ? (folders[req.query.for] || 'lamello_moments') : FOLDER;
  const params = { allowed_formats: image ? 'jpg,jpeg,png,webp' : 'mp4,mov,webm,m4v', folder, timestamp: Math.floor(Date.now() / 1000) };
  res.json({ success: true, data: { cloudName: cloud, apiKey: key, resourceType: image ? 'image' : 'video', ...params, signature: cloudinarySignature(params, secret) } });
}));

// Longues vidéos (films) : envoi direct vers le bucket R2 (pas de limite de 100 Mo de Cloudinary)
router.get('/r2-upload', verifyToken, asyncHandler(async (req, res) => {
  const cfg = r2Config();
  if (!cfg) throw new AppError('Envoi des longues vidéos non configuré sur le serveur', 503);
  const size = Number(req.query.size) || 0;
  if (size < 1 || size > 2 * 1024 ** 3) throw new AppError('Fichier trop lourd (2 Go maximum)', 400);
  const key = `films/${req.user.userId}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.mp4`;
  res.json({ success: true, data: r2UploadUrl(cfg, key) });
}));

router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const { url, publicId } = req.body;
  const kind = req.body.kind === 'image' ? 'image' : 'video';
  const caption = String(req.body.caption || '').trim().slice(0, 300);
  const prefix = `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/${kind}/upload/`;
  const r2 = r2Config(), isR2 = !!r2 && kind === 'video' && typeof url === 'string' && url.startsWith(r2.publicUrl + '/films/') && /^[A-Za-z0-9_\-.\/:]+$/.test(url);
  if (typeof url !== 'string' || !(isR2 || url.startsWith(prefix)) || url.length > 500) throw new AppError(kind === 'image' ? 'Photo invalide' : 'Vidéo invalide', 400);
  const { n } = await db.one("SELECT COUNT(*)::int AS n FROM videos WHERE user_id = $1 AND created_at > NOW() - INTERVAL '24 hours'", [req.user.userId]);
  if (n >= 30) throw new AppError('Limite de 30 publications par jour atteinte', 429);
  const v = await db.one(
    'INSERT INTO videos (user_id, kind, url, public_id, caption) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [req.user.userId, kind, url, typeof publicId === 'string' ? publicId.slice(0, 200) : null, caption || null]
  );
  // Prévenir les abonnés du créateur (en arrière-plan, sans retarder la réponse)
  (async () => {
    const me = await db.one('SELECT first_name FROM users WHERE id = $1', [req.user.userId]);
    const fol = await db.manyOrNone('SELECT follower_id FROM follows WHERE followed_id = $1 LIMIT 500', [req.user.userId]);
    const what = kind === 'image' ? 'une nouvelle photo' : 'une nouvelle vidéo';
    await Promise.all(fol.map(f => pushTo(f.follower_id, { title: `${me.first_name} a publié ${what}`, body: caption ? caption.slice(0, 100) : 'Regarde sur Vibes', tag: 'vibe-' + req.user.userId, url: '/?vibe=' + v.id, kind: 'vibe' }).catch(() => {})));
  })().catch(() => {});
  res.status(201).json({ success: true, data: { id: v.id } });
}));

// Fil : « Pour toi » (classement selon les préférences), « Abonnements », « Enregistrés », publications d'un créateur, ou les plus récentes
router.get('/feed', verifyToken, asyncHandler(async (req, res) => {
  const uid = req.user.userId;
  const mode = ['foryou', 'following', 'saved', 'user', 'latest'].includes(req.query.mode) ? req.query.mode : 'foryou';
  const kind = ['video', 'image'].includes(req.query.kind) ? req.query.kind : null;
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit) || 10));
  const offset = Math.max(0, parseInt(req.query.offset) || 0);
  const tagM = String(req.query.tag || '').toLowerCase().match(/^#?([\p{L}\p{N}_]{2,30})$/u);
  const tag = tagM ? '#' + tagM[1] : null;
  const author = idOf(req.query.user);
  if (mode === 'user' && !author) throw new AppError('Créateur invalide', 400);

  const where = ['v.is_active'], params = [uid];
  const add = v => { params.push(v); return '$' + params.length; };
  if (kind) where.push(`v.kind = ${add(kind)}`);
  if (tag) where.push(`v.caption ILIKE ${add('%' + tag.replace(/[\\%_]/g, '\\$&') + '%')}`);
  const post = rows => (tag ? rows.filter(r => tagsOf(r.caption).includes(tag)) : rows);

  if (mode === 'foryou') {
    const ex = idList(req.query.exclude).slice(0, 300);
    if (ex.length) where.push(`NOT (v.id = ANY(${add(ex)}::int[]))`);
    where.push("v.created_at > NOW() - INTERVAL '120 days'");
    const cands = post(await db.manyOrNone(
      `SELECT ${POST}, (s.video_id IS NOT NULL) AS seen, COALESCE(s.skipped, false) AS skipped
       FROM videos v JOIN users u ON u.id = v.user_id
       LEFT JOIN video_signals s ON s.video_id = v.id AND s.user_id = $1::int
       WHERE ${where.join(' AND ')} ORDER BY v.created_at DESC LIMIT 200`, params));
    const eng = await db.manyOrNone(
      `SELECT v.user_id AS "userId", v.caption, v.kind,
         (CASE WHEN EXISTS (SELECT 1 FROM video_likes l WHERE l.video_id = v.id AND l.user_id = $1) THEN 3 ELSE 0 END
        + CASE WHEN EXISTS (SELECT 1 FROM video_favs f WHERE f.video_id = v.id AND f.user_id = $1) THEN 3 ELSE 0 END
        + CASE WHEN EXISTS (SELECT 1 FROM video_comments c WHERE c.video_id = v.id AND c.user_id = $1 AND c.deleted_at IS NULL) THEN 2 ELSE 0 END
        + CASE WHEN COALESCE(s.skipped, false) THEN -1.5 ELSE COALESCE(s.watched, 0) * 2.5 END) AS weight
       FROM videos v LEFT JOIN video_signals s ON s.video_id = v.id AND s.user_id = $1
       WHERE v.is_active AND (s.user_id IS NOT NULL
         OR EXISTS (SELECT 1 FROM video_likes l WHERE l.video_id = v.id AND l.user_id = $1)
         OR EXISTS (SELECT 1 FROM video_favs f WHERE f.video_id = v.id AND f.user_id = $1)
         OR EXISTS (SELECT 1 FROM video_comments c WHERE c.video_id = v.id AND c.user_id = $1 AND c.deleted_at IS NULL))
       ORDER BY v.created_at DESC LIMIT 300`, [uid]);
    // Priorité absolue aux publications jamais vues ; les déjà vues ne servent qu'à compléter quand il n'y a plus assez de nouveautés
    const unseen = cands.filter(c => !c.seen);
    const prof = buildProfile(eng);
    let out = pickFeed(unseen, prof, { limit });
    if (out.length < limit) { // plus assez de nouveautés : on complète avec les déjà vues, tout à la fin
      const have = new Set(out.map(p => p.id));
      out = out.concat(pickFeed(cands.filter(c => c.seen && !have.has(c.id)), prof, { limit: limit - out.length }));
    }
    return res.json({ success: true, data: out.map(({ seen, skipped, ...p }) => p) });
  }

  let from = 'videos v JOIN users u ON u.id = v.user_id', order = 'v.created_at DESC';
  if (mode === 'following') where.push('EXISTS (SELECT 1 FROM follows fo WHERE fo.follower_id = $1::int AND fo.followed_id = v.user_id)');
  if (mode === 'saved') { from += ' JOIN video_favs sv ON sv.video_id = v.id AND sv.user_id = $1::int'; order = 'sv.created_at DESC'; }
  if (mode === 'user') where.push(`v.user_id = ${add(author)}`);
  const rows = await db.manyOrNone(`SELECT ${POST} FROM ${from} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${add(limit)} OFFSET ${add(offset)}`, params);
  res.json({ success: true, data: post(rows) });
}));

// Recherche : légende, hashtag ou nom du créateur
router.get('/search', verifyToken, asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return res.json({ success: true, data: [] });
  const kind = ['video', 'image'].includes(req.query.kind) ? req.query.kind : null;
  const params = [req.user.userId, '%' + q.replace(/[\\%_]/g, '\\$&') + '%'];
  let sql = `SELECT ${POST} FROM videos v JOIN users u ON u.id = v.user_id
              WHERE v.is_active AND (v.caption ILIKE $2 OR (u.first_name || ' ' || COALESCE(u.last_name, '')) ILIKE $2)`;
  if (kind) { params.push(kind); sql += ' AND v.kind = $3'; }
  sql += ' ORDER BY v.views DESC, v.created_at DESC LIMIT 30';
  res.json({ success: true, data: await db.manyOrNone(sql, params) });
}));

// Ancien fil chronologique (clients non mis à jour)
router.get('/', verifyToken, asyncHandler(async (req, res) => {
  const limit = 10, page = Math.max(1, parseInt(req.query.page) || 1);
  const rows = await db.manyOrNone(
    `SELECT ${POST} FROM videos v JOIN users u ON u.id = v.user_id WHERE v.is_active ORDER BY v.created_at DESC LIMIT $2 OFFSET $3`,
    [req.user.userId, limit, (page - 1) * limit]);
  res.json({ success: true, data: rows });
}));

// Une publication précise (lien partagé)
router.get('/:id', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id);
  if (!id) throw new AppError('Publication invalide', 400);
  const p = await db.oneOrNone(`SELECT ${POST} FROM videos v JOIN users u ON u.id = v.user_id WHERE v.id = $2::int AND v.is_active`, [req.user.userId, id]);
  if (!p) throw new AppError('Publication introuvable ou supprimée', 404);
  res.json({ success: true, data: p });
}));

// J'aime. Avec { keep: true } (double appui) on ne retire jamais un j'aime déjà donné.
router.post('/:id/like', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id);
  if (!id) throw new AppError('Publication invalide', 400);
  const ins = await db.result(
    `INSERT INTO video_likes (video_id, user_id) SELECT $1::int, $2::int
     WHERE EXISTS (SELECT 1 FROM videos WHERE id = $1::int AND is_active) ON CONFLICT DO NOTHING`,
    [id, req.user.userId]
  );
  let liked = ins.rowCount === 1;
  if (!liked) {
    if (req.body && req.body.keep === true) liked = !!(await db.oneOrNone('SELECT 1 FROM video_likes WHERE video_id = $1 AND user_id = $2', [id, req.user.userId]));
    else await db.none('DELETE FROM video_likes WHERE video_id = $1 AND user_id = $2', [id, req.user.userId]);
  }
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM video_likes WHERE video_id = $1', [id]);
  res.json({ success: true, data: { liked, likes: n } });
}));

// Enregistrer / retirer des enregistrés
router.post('/:id/fav', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id);
  if (!id) throw new AppError('Publication invalide', 400);
  const ins = await db.result(
    `INSERT INTO video_favs (video_id, user_id) SELECT $1::int, $2::int
     WHERE EXISTS (SELECT 1 FROM videos WHERE id = $1::int AND is_active) ON CONFLICT DO NOTHING`,
    [id, req.user.userId]
  );
  const saved = ins.rowCount === 1;
  if (!saved) await db.none('DELETE FROM video_favs WHERE video_id = $1 AND user_id = $2', [id, req.user.userId]);
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM video_favs WHERE video_id = $1', [id]);
  res.json({ success: true, data: { saved, favs: n } });
}));

router.post('/:id/share', verifyToken, asyncHandler(async (req, res) => {
  const r = await db.oneOrNone('UPDATE videos SET shares = shares + 1 WHERE id = $1 AND is_active RETURNING shares', [idOf(req.params.id) || 0]);
  res.json({ success: true, data: { shares: r ? r.shares : 0 } });
}));

router.post('/:id/view', verifyToken, asyncHandler(async (req, res) => {
  await db.none('UPDATE videos SET views = views + 1 WHERE id = $1 AND is_active', [idOf(req.params.id) || 0]);
  res.json({ success: true });
}));

// Ce que la personne a regardé : part regardée (0 à 1) et saut rapide, pour personnaliser son fil
router.post('/:id/signal', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id);
  if (!id) throw new AppError('Publication invalide', 400);
  const watched = Math.max(0, Math.min(1, Number(req.body.watched) || 0));
  const skipped = req.body.skipped === true;
  await db.none(
    `INSERT INTO video_signals (user_id, video_id, watched, skipped)
     SELECT $1::int, $2::int, $3::real, $4::boolean WHERE EXISTS (SELECT 1 FROM videos WHERE id = $2::int AND is_active)
     ON CONFLICT (user_id, video_id) DO UPDATE SET
       watched = GREATEST(video_signals.watched, EXCLUDED.watched),
       skipped = (EXCLUDED.skipped AND GREATEST(video_signals.watched, EXCLUDED.watched) < 0.25),
       updated_at = NOW()`,
    [req.user.userId, id, watched, skipped]);
  res.json({ success: true });
}));

// ----- Commentaires -----
router.get('/:id/comments', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id), uid = req.user.userId;
  if (!id) throw new AppError('Publication invalide', 400);
  const offset = Math.max(0, parseInt(req.query.offset) || 0);
  const rows = await db.manyOrNone(
    `SELECT c.id, c.content, c.created_at AS "createdAt", u.id AS "userId", u.first_name AS "firstName", u.last_name AS "lastName", u.avatar,
            (c.user_id = $1) AS mine, (v.user_id = $1) AS "canDelete"
     FROM video_comments c JOIN users u ON u.id = c.user_id JOIN videos v ON v.id = c.video_id
     WHERE c.video_id = $2 AND c.deleted_at IS NULL AND v.is_active ORDER BY c.id DESC LIMIT 50 OFFSET $3`, [uid, id, offset]);
  res.json({ success: true, data: rows.map(r => ({ ...r, canDelete: r.mine || r.canDelete })) });
}));

router.post('/:id/comments', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id), uid = req.user.userId;
  const content = String(req.body.content || '').trim();
  if (!id) throw new AppError('Publication invalide', 400);
  if (!content || content.length > 500) throw new AppError('Commentaire vide ou trop long (500 caractères maximum)', 400);
  const recent = await db.one("SELECT COUNT(*)::int AS n FROM video_comments WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 minute'", [uid]);
  if (recent.n >= 10) throw new AppError('Doucement : trop de commentaires en peu de temps', 429);
  const c = await db.oneOrNone(
    `INSERT INTO video_comments (video_id, user_id, content) SELECT $1::int, $2::int, $3 WHERE EXISTS (SELECT 1 FROM videos WHERE id = $1::int AND is_active)
     RETURNING id, content, created_at AS "createdAt"`, [id, uid, content]);
  if (!c) throw new AppError('Publication introuvable', 404);
  const u = await db.one('SELECT id AS "userId", first_name AS "firstName", last_name AS "lastName", avatar FROM users WHERE id = $1', [uid]);
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM video_comments WHERE video_id = $1 AND deleted_at IS NULL', [id]);
  res.status(201).json({ success: true, data: { ...c, ...u, mine: true, canDelete: true, total: n } });
}));

// Supprimer un commentaire : son auteur ou le créateur de la publication
router.delete('/:id/comments/:cid', verifyToken, asyncHandler(async (req, res) => {
  const id = idOf(req.params.id), cid = idOf(req.params.cid), uid = req.user.userId;
  if (!id || !cid) throw new AppError('Requête invalide', 400);
  const r = await db.oneOrNone(
    `UPDATE video_comments SET deleted_at = NOW()
     WHERE id = $1 AND video_id = $2 AND deleted_at IS NULL
       AND (user_id = $3 OR EXISTS (SELECT 1 FROM videos WHERE id = $2 AND user_id = $3)) RETURNING id`, [cid, id, uid]);
  if (!r) throw new AppError('Commentaire introuvable ou non autorisé', 403);
  const { n } = await db.one('SELECT COUNT(*)::int AS n FROM video_comments WHERE video_id = $1 AND deleted_at IS NULL', [id]);
  res.json({ success: true, data: { total: n } });
}));

router.delete('/:id', verifyToken, asyncHandler(async (req, res) => {
  const v = await db.oneOrNone('UPDATE videos SET is_active = false WHERE id = $1 AND user_id = $2 RETURNING id', [idOf(req.params.id) || 0, req.user.userId]);
  if (!v) throw new AppError('Publication introuvable ou non autorisée', 403);
  res.json({ success: true });
}));

export default router;
