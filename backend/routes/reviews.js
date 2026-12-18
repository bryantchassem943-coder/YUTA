import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

// Liste des avis d'un produit (route publique)
router.get('/product/:productId', asyncHandler(async (req, res) => {
  const reviews = await db.manyOrNone(
    `SELECT r.id, r.rating, r.comment, r.is_verified_purchase as "isVerifiedPurchase",
            r.created_at as "createdAt", r.updated_at as "updatedAt",
            u.first_name as "firstName"
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1
     ORDER BY r.created_at DESC`,
    [req.params.productId]
  );

  const stats = await db.one(
    `SELECT COALESCE(AVG(rating), 0) as average, COUNT(*) as total
     FROM reviews WHERE product_id = $1`,
    [req.params.productId]
  );

  res.json({
    success: true,
    data: {
      reviews,
      average: Number(stats.average),
      total: parseInt(stats.total)
    }
  });
}));

// Mon avis sur ce produit (pour pre-remplir le formulaire si deja poste)
router.get('/product/:productId/mine', verifyToken, asyncHandler(async (req, res) => {
  const review = await db.oneOrNone(
    `SELECT id, rating, comment, is_verified_purchase as "isVerifiedPurchase" FROM reviews WHERE product_id = $1 AND user_id = $2`,
    [req.params.productId, req.user.userId]
  );
  res.json({ success: true, data: { review } });
}));

// Poster ou mettre a jour un avis (un seul avis par personne et par produit)
router.post('/product/:productId', verifyToken, asyncHandler(async (req, res) => {
  const { rating, comment } = req.body;
  const productId = req.params.productId;

  if (!rating || rating < 1 || rating > 5) {
    throw new AppError('Note invalide (1 a 5)', 400);
  }

  // Verifie si cet utilisateur a deja achete et paye ce produit (juste pour
  // afficher le badge "Achat verifie", n'importe qui peut commenter)
  const purchase = await db.oneOrNone(
    `SELECT 1 FROM order_items oi
     JOIN orders o ON oi.order_id = o.id
     WHERE oi.product_id = $1 AND o.buyer_id = $2 AND o.payment_status = 'paid'
     LIMIT 1`,
    [productId, req.user.userId]
  );
  const isVerifiedPurchase = !!purchase;

  const review = await db.one(
    `INSERT INTO reviews (product_id, user_id, rating, comment, is_verified_purchase, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (product_id, user_id)
     DO UPDATE SET rating = $3, comment = $4, is_verified_purchase = $5, updated_at = NOW()
     RETURNING id, rating, comment, is_verified_purchase as "isVerifiedPurchase", created_at as "createdAt"`,
    [productId, req.user.userId, rating, comment || null, isVerifiedPurchase]
  );

  // Recalcule la note moyenne du produit et celle de sa boutique
  await recalculateProductRating(productId);

  res.status(201).json({ success: true, data: { review } });
}));

// Supprimer mon propre avis
router.delete('/:reviewId', verifyToken, asyncHandler(async (req, res) => {
  const deleted = await db.oneOrNone(
    `DELETE FROM reviews WHERE id = $1 AND user_id = $2 RETURNING product_id as "productId"`,
    [req.params.reviewId, req.user.userId]
  );
  if (!deleted) throw new AppError('Avis introuvable ou non autorise', 403);

  await recalculateProductRating(deleted.productId);

  res.json({ success: true, message: 'Avis supprime' });
}));

// Recalcule products.rating/total_reviews, puis la moyenne de la boutique
// (moyenne de tous les avis sur tous ses produits, pas une simple moyenne des moyennes).
async function recalculateProductRating(productId) {
  const productStats = await db.one(
    `SELECT COALESCE(AVG(rating), 0) as average, COUNT(*) as total FROM reviews WHERE product_id = $1`,
    [productId]
  );
  const product = await db.one(
    `UPDATE products SET rating = $1, total_reviews = $2 WHERE id = $3 RETURNING shop_id as "shopId"`,
    [productStats.average, productStats.total, productId]
  );

  const shopStats = await db.one(
    `SELECT COALESCE(AVG(r.rating), 0) as average, COUNT(r.id) as total
     FROM reviews r JOIN products p ON r.product_id = p.id
     WHERE p.shop_id = $1`,
    [product.shopId]
  );
  await db.none(
    `UPDATE shops SET rating = $1, total_reviews = $2 WHERE id = $3`,
    [shopStats.average, shopStats.total, product.shopId]
  );
}

export default router;