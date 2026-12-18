import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';
import { v4 as uuidv4 } from 'uuid';
import { parseOrderItems, ORDER_STATUSES } from '../utils/validators.js';

const router = express.Router();

// Créer une commande : validation stricte, prix relus en base, transaction unique.
// Le contrôle de stock est activé avec ENFORCE_STOCK=true (désactivé par défaut : de nombreux
// produits existants ont stock = 0 par défaut).
router.post('/', verifyToken, asyncHandler(async (req, res) => {
  const { items, shippingAddress, paymentMethod } = req.body;
  const shopId = Number(req.body.shopId);
  if (!Number.isInteger(shopId) || shopId < 1 || !shippingAddress) throw new AppError('Missing required fields', 400);
  const parsed = parseOrderItems(items);
  if (parsed.error) throw new AppError(parsed.error, 400);
  const enforceStock = process.env.ENFORCE_STOCK === 'true';

  const order = await db.tx(async t => {
    const shop = await t.oneOrNone('SELECT user_id FROM shops WHERE id = $1', [shopId]);
    if (!shop) throw new AppError('Boutique introuvable', 404);
    if (shop.user_id === req.user.userId) throw new AppError('Vous ne pouvez pas commander dans votre propre boutique', 400);

    const ids = parsed.items.map(i => i.productId);
    const products = await t.manyOrNone(
      'SELECT id, price, stock FROM products WHERE id IN ($1:csv) AND shop_id = $2 AND is_active = true FOR UPDATE',
      [ids, shopId]
    );
    const byId = new Map(products.map(p => [p.id, p]));
    let total = 0;
    for (const it of parsed.items) {
      const p = byId.get(it.productId);
      if (!p || !(Number(p.price) > 0)) throw new AppError(`Produit ${it.productId} indisponible dans cette boutique`, 400);
      if (enforceStock && p.stock < it.quantity) throw new AppError(`Stock insuffisant pour le produit ${it.productId}`, 409);
      total += Number(p.price) * it.quantity;
    }

    const orderNumber = `ORD-${Date.now()}-${uuidv4().substring(0, 8)}`;
    const created = await t.one(
      `INSERT INTO orders (order_number, buyer_id, shop_id, total_amount, payment_method, shipping_address, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id, order_number as "orderNumber", buyer_id as "buyerId", shop_id as "shopId",
                 total_amount as "totalAmount", status, payment_status as "paymentStatus", created_at as "createdAt"`,
      [orderNumber, req.user.userId, shopId, total, paymentMethod || null, JSON.stringify(shippingAddress)]
    );
    for (const it of parsed.items) {
      await t.none(
        `INSERT INTO order_items (order_id, product_id, quantity, price, variant_selections, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [created.id, it.productId, it.quantity, byId.get(it.productId).price, JSON.stringify(it.variants)]
      );
      if (enforceStock) await t.none('UPDATE products SET stock = stock - $1 WHERE id = $2', [it.quantity, it.productId]);
    }
    return created;
  });

  res.status(201).json({ success: true, message: 'Order created successfully', data: { order } });
}));

router.get('/user/me', verifyToken, asyncHandler(async (req, res) => {
  const orders = await db.manyOrNone(
    `SELECT o.id, o.order_number as "orderNumber", o.total_amount as "totalAmount", o.status,
            o.payment_status as "paymentStatus", o.created_at as "createdAt", s.name as "shopName"
     FROM orders o JOIN shops s ON o.shop_id = s.id
     WHERE o.buyer_id = $1 ORDER BY o.created_at DESC`,
    [req.user.userId]
  );
  res.json({ success: true, data: { orders } });
}));

// Commandes reçues par la boutique du vendeur connecté (alimente l'onglet « Ventes »).
router.get('/seller/me', verifyToken, asyncHandler(async (req, res) => {
  const orders = await db.manyOrNone(
    `SELECT o.id, o.order_number as "orderNumber", o.total_amount as "totalAmount", o.status,
            o.payment_status as "paymentStatus", o.created_at as "createdAt", u.first_name as "buyerName",
            (SELECT COALESCE(SUM(quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) as "itemCount"
     FROM orders o
     JOIN shops s ON o.shop_id = s.id
     JOIN users u ON u.id = o.buyer_id
     WHERE s.user_id = $1
     ORDER BY o.created_at DESC LIMIT 200`,
    [req.user.userId]
  );
  res.json({ success: true, data: { orders } });
}));

router.get('/:orderId', verifyToken, asyncHandler(async (req, res) => {
  const order = await db.oneOrNone(
    `SELECT o.* FROM orders o LEFT JOIN shops s ON o.shop_id = s.id
     WHERE o.id = $1 AND (o.buyer_id = $2 OR s.user_id = $2)`,
    [req.params.orderId, req.user.userId]
  );
  if (!order) throw new AppError('Commande introuvable ou non autorisee', 403);
  const items = await db.manyOrNone('SELECT * FROM order_items WHERE order_id = $1', [req.params.orderId]);
  res.json({ success: true, data: { order, items } });
}));

router.put('/:orderId/status', verifyToken, asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!ORDER_STATUSES.includes(status)) throw new AppError(`Statut invalide (${ORDER_STATUSES.join(', ')})`, 400);
  const order = await db.oneOrNone(
    `UPDATE orders SET status = $1
     WHERE id = $2 AND shop_id IN (SELECT id FROM shops WHERE user_id = $3)
     RETURNING *`,
    [status, req.params.orderId, req.user.userId]
  );
  if (!order) throw new AppError('Commande introuvable ou non autorisee', 403);
  res.json({ success: true, message: 'Order status updated', data: { order } });
}));

export default router;
