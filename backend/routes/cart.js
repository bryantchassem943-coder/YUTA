import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

// NOTE: la table reelle est "cartItems" (camelCase, creee avec guillemets).
// Toutes les references doivent etre entre guillemets doubles pour respecter la casse exacte.

// Get cart
router.get('/', verifyToken, asyncHandler(async (req, res, next) => {
  const items = await db.manyOrNone(
    `SELECT c.id, c."productId" as "productId", c.quantity, c."variantSelections" as "variantSelections",
            p.name, p.price, p.images, s.name as "shopName", s.id as "shopId"
     FROM "cartItems" c
     JOIN products p ON c."productId" = p.id
     JOIN shops s ON p.shop_id = s.id
     WHERE c."userId" = $1`,
    [req.user.userId]
  );

  res.json({ success: true, data: { items } });
}));

// Add to cart
router.post('/add', verifyToken, asyncHandler(async (req, res, next) => {
  const { productId, quantity, variantSelections } = req.body;

  if (!productId || !quantity) {
    throw new AppError('Missing required fields', 400);
  }

  // Check if item already in cart
  const existing = await db.oneOrNone(
    'SELECT id FROM "cartItems" WHERE "userId" = $1 AND "productId" = $2',
    [req.user.userId, productId]
  );

  let item;
  if (existing) {
    item = await db.one(
      'UPDATE "cartItems" SET quantity = quantity + $1 WHERE id = $2 RETURNING *',
      [quantity, existing.id]
    );
  } else {
    // Pas de colonne updatedAt sur cette table (verifie contre le vrai schema)
    item = await db.one(
      `INSERT INTO "cartItems" ("userId", "productId", quantity, "variantSelections", "createdAt")
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING *`,
      [req.user.userId, productId, quantity, JSON.stringify(variantSelections || {})]
    );
  }

  res.json({ success: true, message: 'Item added to cart', data: { item } });
}));

// Update cart item (uniquement le sien)
router.put('/:cartItemId', verifyToken, asyncHandler(async (req, res, next) => {
  const { quantity } = req.body;

  const item = await db.oneOrNone(
    'UPDATE "cartItems" SET quantity = $1 WHERE id = $2 AND "userId" = $3 RETURNING *',
    [quantity, req.params.cartItemId, req.user.userId]
  );
  if (!item) throw new AppError('Article introuvable ou non autorise', 403);

  res.json({ success: true, message: 'Cart item updated', data: { item } });
}));

// Remove from cart (uniquement le sien)
router.delete('/:cartItemId', verifyToken, asyncHandler(async (req, res, next) => {
  const deleted = await db.oneOrNone(
    'DELETE FROM "cartItems" WHERE id = $1 AND "userId" = $2 RETURNING id',
    [req.params.cartItemId, req.user.userId]
  );
  if (!deleted) throw new AppError('Article introuvable ou non autorise', 403);

  res.json({ success: true, message: 'Item removed from cart' });
}));

export default router;
