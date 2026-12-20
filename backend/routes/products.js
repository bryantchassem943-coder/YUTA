import express from 'express';
import { verifyToken, verifyUserType } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

// La colonne "images" (jsonb) transporte aussi colors/sizes/colorImages,
// pas seulement une liste d'URLs, pour eviter d'ajouter des colonnes en plus.
// Forme attendue : { main, gallery: [...], colors: [...], sizes: [...], colorImages: { "Rouge": "url" } }

// Convertit une ligne brute de la table products en objet pret pour le frontend
function formatProduct(p) {
  const images = p.images || {};
  return {
    id: p.id,
    shopId: p.shop_id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    category: p.category,
    price: Number(p.price),
    originalPrice: p.original_price ? Number(p.original_price) : null,
    stock: p.stock,
    isActive: p.is_active,
    isApproved: p.is_approved,
    rating: p.rating ? Number(p.rating) : 4.5,
    totalReviews: p.total_reviews || 0,
    createdAt: p.created_at,
    img: images.main || (images.gallery && images.gallery[0]) || '',
    images: images,
    colors: images.colors || [],
    sizes: images.sizes || [],
    colorImages: images.colorImages || {},
    // Champs ajoutes via JOIN shops (presents seulement si la requete les inclut)
    seller: p.shop_name || null,
    sellerId: p.shop_user_id || null,
    shopSlug: p.shop_slug || null,
    sellerVerified: p.shop_is_verified || false
  };
}

const CAT_GROUPS = {
  'mode & vêtements': ['mode & vêtements', 'mode', 'vêtements', 'vetements', 'accessoires'],
  'électronique': ['électronique', 'electronique'],
  'maison & déco': ['maison & déco', 'maison'],
  'beauté & santé': ['beauté & santé', 'beauté', 'beaute'],
  'sport & loisirs': ['sport & loisirs', 'sport'],
  'auto & moto': ['auto & moto', 'auto']
};

// Get all products with filters (route publique, utilisee par index/categories/product)
// Valeurs proposées par les filtres de Découvrir : catégories et pays des vendeurs ayant des produits actifs
router.get('/meta', asyncHandler(async (req, res) => {
  const [cats, countries, price] = await Promise.all([
    db.manyOrNone("SELECT category, COUNT(*)::int AS n FROM products WHERE is_active AND category IS NOT NULL AND category <> '' GROUP BY category ORDER BY n DESC, category"),
    db.manyOrNone(`SELECT su.country, COUNT(*)::int AS n FROM products p JOIN shops s ON s.id = p.shop_id JOIN users su ON su.id = s.user_id
                   WHERE p.is_active AND su.country IS NOT NULL AND su.country <> '' GROUP BY su.country ORDER BY n DESC, su.country`),
    db.one('SELECT COALESCE(MIN(price), 0)::float AS min, COALESCE(MAX(price), 0)::float AS max FROM products WHERE is_active')
  ]);
  res.json({ success: true, data: { categories: cats.map(c => c.category), countries: countries.map(c => c.country), price } });
}));

const SORTS = {
  new: 'p.created_at DESC',
  price_asc: 'p.price ASC, p.created_at DESC',
  price_desc: 'p.price DESC, p.created_at DESC',
  rating: 'p.rating DESC NULLS LAST, p.total_reviews DESC, p.created_at DESC'
};

router.get('/', asyncHandler(async (req, res, next) => {
  const { category, shopId, minPrice, maxPrice, search, country, inStock, verified, sort } = req.query;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 40));
  const offset = (page - 1) * limit;

  let query = `
    SELECT p.*, s.name as shop_name, s.user_id as shop_user_id, s.slug as shop_slug, s.is_verified as shop_is_verified
    FROM products p
    JOIN shops s ON p.shop_id = s.id
    JOIN users su ON su.id = s.user_id
    WHERE p.is_active = true
  `;
  const params = [];
  let paramCount = 1;

  if (category) {
    // Une catégorie regroupe ses anciens libellés (ex. « Vêtements » et « Accessoires » font partie de « Mode & Vêtements »)
    const key = String(category).trim().toLowerCase();
    const group = CAT_GROUPS[key] || [key];
    query += ` AND LOWER(p.category) = ANY($${paramCount++}::text[])`;
    params.push(group);
  }

  if (shopId) {
    query += ` AND p.shop_id = $${paramCount++}`;
    params.push(shopId);
  }

  const num = v => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  if (num(minPrice) !== null) {
    query += ` AND p.price >= $${paramCount++}`;
    params.push(num(minPrice));
  }

  if (num(maxPrice) !== null) {
    query += ` AND p.price <= $${paramCount++}`;
    params.push(num(maxPrice));
  }

  if (country) {
    query += ` AND su.country ILIKE $${paramCount++}`;
    params.push(String(country));
  }
  if (inStock === '1') query += ' AND p.stock > 0';
  if (verified === '1') query += ' AND s.is_verified = true';

  if (search) {
    query += ` AND (p.name ILIKE $${paramCount++} OR p.description ILIKE $${paramCount++})`;
    params.push(`%${search}%`);
    params.push(`%${search}%`);
  }

  query += ` ORDER BY ${SORTS[sort] || SORTS.new} LIMIT $${paramCount++} OFFSET $${paramCount++}`;
  params.push(limit, offset);

  const rows = await db.manyOrNone(query, params);

  res.json({ success: true, data: { products: rows.map(formatProduct), page: Number(page), limit: Number(limit) } });
}));

// Produits du vendeur connecte (tous statuts confondus, pour le dashboard)
router.get('/mine/all', verifyToken, asyncHandler(async (req, res, next) => {
  const rows = await db.manyOrNone(
    `SELECT p.*, s.name as shop_name, s.user_id as shop_user_id, s.slug as shop_slug, s.is_verified as shop_is_verified
     FROM products p
     JOIN shops s ON p.shop_id = s.id
     WHERE s.user_id = $1
     ORDER BY p.created_at DESC`,
    [req.user.userId]
  );
  res.json({ success: true, data: { products: rows.map(formatProduct) } });
}));

// Get product by ID (route publique)
router.get('/:productId', asyncHandler(async (req, res, next) => {
  const product = await db.oneOrNone(
    `SELECT p.*, s.name as shop_name, s.user_id as shop_user_id, s.slug as shop_slug, s.is_verified as shop_is_verified
     FROM products p
     JOIN shops s ON p.shop_id = s.id
     WHERE p.id = $1`,
    [req.params.productId]
  );

  if (!product) {
    throw new AppError('Product not found', 404);
  }

  res.json({ success: true, data: { product: formatProduct(product) } });
}));

// Create product (seller only)
router.post('/', verifyToken, verifyUserType(['seller']), asyncHandler(async (req, res, next) => {
  const {
    shopId, name, description, category, price, originalPrice, stock,
    colors, sizes, colorImages, mainImage, gallery, isActive
  } = req.body;

  if (!name || !price || !shopId) {
    throw new AppError('Missing required fields', 400);
  }

  // Verifie que la boutique appartient bien au vendeur connecte
  const shop = await db.oneOrNone('SELECT id FROM shops WHERE id = $1 AND user_id = $2', [shopId, req.user.userId]);
  if (!shop) throw new AppError('Boutique introuvable ou non autorisee', 403);

  const slug = `${name.toLowerCase().replace(/\s+/g, '-').substring(0, 280)}-${Date.now()}`;

  const imagesPayload = {
    main: mainImage || null,
    gallery: gallery || [],
    colors: colors || [],
    sizes: sizes || [],
    colorImages: colorImages || {}
  };

  const row = await db.one(
    `INSERT INTO products (shop_id, name, slug, description, category, price, original_price, stock, images, is_active, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
     RETURNING *`,
    [shopId, name, slug, description || '', category || null, price, originalPrice || null, stock || 0, JSON.stringify(imagesPayload), isActive !== false]
  );

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: { product: formatProduct(row) }
  });
}));

// Update product (le vendeur doit posseder la boutique du produit)
router.put('/:productId', verifyToken, asyncHandler(async (req, res, next) => {
  const {
    name, description, category, price, originalPrice, stock,
    colors, sizes, colorImages, mainImage, gallery, isActive
  } = req.body;

  const owned = await db.oneOrNone(
    `SELECT p.* FROM products p JOIN shops s ON p.shop_id = s.id WHERE p.id = $1 AND s.user_id = $2`,
    [req.params.productId, req.user.userId]
  );
  if (!owned) throw new AppError('Produit introuvable ou non autorise', 403);

  const existingImages = owned.images || {};
  const imagesPayload = {
    main: mainImage !== undefined ? mainImage : existingImages.main,
    gallery: gallery !== undefined ? gallery : (existingImages.gallery || []),
    colors: colors !== undefined ? colors : (existingImages.colors || []),
    sizes: sizes !== undefined ? sizes : (existingImages.sizes || []),
    colorImages: colorImages !== undefined ? colorImages : (existingImages.colorImages || {})
  };

  const row = await db.one(
    `UPDATE products SET
       name = COALESCE($1, name),
       description = COALESCE($2, description),
       category = COALESCE($3, category),
       price = COALESCE($4, price),
       original_price = $5,
       stock = COALESCE($6, stock),
       images = $7,
       is_active = COALESCE($8, is_active)
     WHERE id = $9
     RETURNING *`,
    [name, description, category, price, originalPrice ?? owned.original_price, stock, JSON.stringify(imagesPayload), isActive, req.params.productId]
  );

  res.json({ success: true, message: 'Product updated', data: { product: formatProduct(row) } });
}));

// Bascule rapide actif/inactif (utilisee par les boutons "Publier/Retirer" du dashboard)
router.put('/:productId/status', verifyToken, asyncHandler(async (req, res, next) => {
  const { isActive } = req.body;

  const row = await db.oneOrNone(
    `UPDATE products SET is_active = $1
     WHERE id = $2 AND shop_id IN (SELECT id FROM shops WHERE user_id = $3)
     RETURNING *`,
    [!!isActive, req.params.productId, req.user.userId]
  );
  if (!row) throw new AppError('Produit introuvable ou non autorise', 403);

  res.json({ success: true, message: 'Status updated', data: { product: formatProduct(row) } });
}));

// Delete product (idem : verification de propriete)
router.delete('/:productId', verifyToken, asyncHandler(async (req, res, next) => {
  const owned = await db.oneOrNone(
    `SELECT p.id FROM products p JOIN shops s ON p.shop_id = s.id WHERE p.id = $1 AND s.user_id = $2`,
    [req.params.productId, req.user.userId]
  );
  if (!owned) throw new AppError('Produit introuvable ou non autorise', 403);

  await db.none('DELETE FROM products WHERE id = $1', [req.params.productId]);

  res.json({ success: true, message: 'Product deleted' });
}));

export default router;