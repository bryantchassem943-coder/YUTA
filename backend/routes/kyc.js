import express from 'express';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { verifyToken } from '../middleware/auth.js';
import db from '../config/database.js';
import { sendKycStatusEmail } from '../services/emailService.js';
import { analyzeSubmission } from '../services/kycAi.js';

const router = express.Router();

// Liste des id utilisateur autorises a valider le KYC (toi)
// Ajoute ADMIN_USER_IDS=6 dans le .env (ou 6,12 pour plusieurs admins)
const ADMIN_IDS = (process.env.ADMIN_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
console.log('ADMIN_IDS chargés:', ADMIN_IDS);
function verifyAdmin(req, res, next) {
  if (!ADMIN_IDS.includes(String(req.user.userId))) {
    return next(new AppError('Acces reserve a l administrateur', 403));
  }
  next();
}

// Soumettre une demande KYC (vendeur)
router.post('/submit', verifyToken, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { fullName, dateOfBirth, nationality, idType, idNumber, photoData, shopId } = req.body;

  if (!fullName || !idNumber || !photoData) {
    throw new AppError('Nom, numero de piece et photo requis', 400);
  }

  // Empeche les soumissions multiples en attente pour le meme utilisateur
  const existing = await db.oneOrNone(
    `SELECT id FROM kyc_submissions WHERE user_id = $1 AND status = 'pending'`,
    [req.user.userId]
  );
  if (existing) throw new AppError('Une demande est deja en attente de validation', 409);

  const { n: today } = await db.one("SELECT COUNT(*)::int AS n FROM kyc_submissions WHERE user_id = $1 AND created_at > NOW() - INTERVAL '24 hours'", [req.user.userId]);
  if (today >= 5) throw new AppError('Trop de demandes aujourd’hui. Réessaie demain.', 429);

  const submission = await db.one(
    `INSERT INTO kyc_submissions (user_id, shop_id, full_name, date_of_birth, nationality, id_type, id_number, photo_data, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', NOW())
     RETURNING id, status, created_at as "createdAt"`,
    [req.user.userId, shopId || null, fullName, dateOfBirth || null, nationality || null, idType || null, idNumber, photoData]
  );

  if (shopId) {
    await db.none(`UPDATE shops SET kyc_status = 'pending' WHERE id = $1`, [shopId]);
  }

  // Analyse automatique en arrière-plan : validation, rejet ou renvoi vers l'administrateur
  analyzeSubmission(submission.id).catch(e => console.error('[kyc-ai]', e.message));

  res.status(201).json({ success: true, message: 'Demande envoyée : analyse en cours', data: { submission } });
}));

// Statut KYC de l'utilisateur connecte
router.get('/status', verifyToken, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const latest = await db.oneOrNone(
    `SELECT status, admin_note as "adminNote", created_at as "createdAt", reviewed_at as "reviewedAt"
     FROM kyc_submissions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [req.user.userId]
  );
  res.json({ success: true, data: { submission: latest || null } });
}));

// [ADMIN] Liste des demandes en attente
router.get('/pending', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const submissions = await db.manyOrNone(`
    SELECT k.id, k.user_id as "userId", k.shop_id as "shopId", k.full_name as "fullName",
           k.date_of_birth as "dateOfBirth", k.nationality, k.id_type as "idType", k.id_number as "idNumber",
           k.photo_data as "photoData", k.status, k.created_at as "createdAt",
           k.ai_decision as "aiDecision", k.ai_confidence as "aiConfidence", k.ai_reasons as "aiReasons", k.ai_extracted as "aiExtracted",
           u.email, s.name as "shopName"
    FROM kyc_submissions k
    JOIN users u ON u.id = k.user_id
    LEFT JOIN shops s ON s.id = k.shop_id
    WHERE k.status = 'pending'
    ORDER BY k.created_at ASC
  `);
  res.json({ success: true, data: { submissions } });
}));

// [ADMIN] Dernières décisions prises par l'IA (contrôle et traçabilité)
router.get('/recent', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const rows = await db.manyOrNone(`
    SELECT k.id, k.full_name AS "fullName", k.status, k.admin_note AS "adminNote", k.ai_decision AS "aiDecision",
           k.ai_confidence AS "aiConfidence", k.ai_reasons AS "aiReasons", k.ai_checked_at AS "aiCheckedAt",
           k.reviewed_by AS "reviewedBy", k.reviewed_at AS "reviewedAt", u.email
      FROM kyc_submissions k JOIN users u ON u.id = k.user_id
     WHERE k.status <> 'pending' ORDER BY COALESCE(k.reviewed_at, k.created_at) DESC LIMIT 40`);
  res.json({ success: true, data: { submissions: rows } });
}));

// [ADMIN] Relancer l'analyse de l'IA sur une demande en attente
router.post('/:id/reanalyze', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  const out = await analyzeSubmission(Number(req.params.id));
  if (!out) throw new AppError('Demande introuvable ou déjà traitée', 404);
  res.json({ success: true, data: { decision: out.decision, reasons: out.reasons } });
}));

// [ADMIN] Approuver / rejeter une demande
router.put('/:id/review', verifyToken, verifyAdmin, asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!['approved', 'rejected'].includes(status)) {
    throw new AppError('Statut invalide (approved ou rejected)', 400);
  }

  const submission = await db.oneOrNone(
    `UPDATE kyc_submissions
     SET status = $1, admin_note = $2, reviewed_by = $3, reviewed_at = NOW()
     WHERE id = $4 AND status = 'pending'
     RETURNING id, user_id as "userId", shop_id as "shopId", status`,
    [status, note || null, req.user.userId, req.params.id]
  );
  if (!submission) throw new AppError('Demande introuvable ou deja traitee', 404);

  // Synchronise le statut sur la boutique (kyc_status existe deja dans ton schema)
  if (submission.shopId) {
    await db.none('UPDATE shops SET kyc_status = $1 WHERE id = $2', [status, submission.shopId]);
  }
  if (status === 'approved' && submission.shopId) {
    await db.none('UPDATE shops SET is_verified = true WHERE id = $1', [submission.shopId]);
  }

  const submitter = await db.oneOrNone('SELECT email, first_name as "firstName" FROM users WHERE id = $1', [submission.userId]);
  if (submitter) sendKycStatusEmail(submitter, status, note).catch(() => {});

  res.json({ success: true, message: 'Demande mise a jour', data: { submission } });
}));

export default router;
