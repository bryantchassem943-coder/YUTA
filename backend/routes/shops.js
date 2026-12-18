import express from 'express';
import { verifyToken, verifyUserType } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import db from '../config/database.js';

const router = express.Router();

// Create shop (for sellers)
router.post('/', verifyToken, verifyUserType(['seller']), asyncHandler(async (req, res, next) => {
  const { name, description, category } = req.body;

  if (!name) {
    throw new AppError('Shop name is required', 400);
  }

  // Generate slug
  const slug = name.toLowerCase().replace(/\s+/g, '-').substring(0, 200);

  // Check if shop already exists for user
  const existingShop = await db.oneOrNone(
    'SELECT id FROM shops WHERE user_id = $1',
    [req.user.userId]
  );

  if (existingShop) {
    throw new AppError('User already has a shop', 409);
  }

  const shop = await db.one(
    `INSERT INTO shops (user_id, name, slug, description, category, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     RETURNING id, user_id as "userId", name, slug, description, category, tier, is_verified as "isVerified"`,
    [req.user.userId, name, slug, description, category]
  );

  res.status(201).json({
    success: true,
    message: 'Shop created successfully',
    data: { shop }
  });
}));

// Get shop by slug (route publique, utilisee par boutique.html)
router.get('/slug/:slug', asyncHandler(async (req, res, next) => {
  const shop = await db.oneOrNone(
    `SELECT s.id, s.user_id as "userId", s.name, s.slug, s.description, s.tagline, s.logo, s.banner, s.category,
            s.rating, s.total_reviews as "totalReviews", s.is_verified as "isVerified", s.tier, s.created_at as "createdAt",
            s.theme_color as "themeColor", s.theme_color2 as "themeColor2",
            u.first_name as "firstName", u.last_name as "lastName"
     FROM shops s
     JOIN users u ON s.user_id = u.id
     WHERE s.slug = $1`,
    [req.params.slug]
  );

  if (!shop) {
    throw new AppError('Shop not found', 404);
  }

  res.json({ success: true, data: { shop } });
}));

// Get user's shop (le proprietaire recoit en plus welcomeMessage, prive)
router.get('/user/:userId', asyncHandler(async (req, res, next) => {
  const shop = await db.oneOrNone(
    `SELECT id, user_id as "userId", name, slug, description, tagline, logo, banner, category, rating,
            total_reviews as "totalReviews", is_verified as "isVerified", tier, welcome_message as "welcomeMessage",
            theme_color as "themeColor", theme_color2 as "themeColor2"
     FROM shops WHERE user_id = $1`,
    [req.params.userId]
  );

  if (!shop) {
    throw new AppError('Shop not found', 404);
  }

  // welcomeMessage est une info privee du vendeur : on ne la renvoie qu'au proprietaire connecte
  const authHeader = req.headers.authorization;
  let isOwner = false;
  if (authHeader) {
    try {
      const jwt = await import('jsonwebtoken');
      const decoded = jwt.default.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
      isOwner = decoded.userId === shop.userId;
    } catch (e) { /* token invalide ou absent : isOwner reste false */ }
  }
  if (!isOwner) delete shop.welcomeMessage;

  res.json({ success: true, data: { shop } });
}));

// Update shop (le vendeur doit posseder la boutique ; COALESCE evite d'ecraser
// les champs non envoyes dans la requete, ex: sauvegarder juste le nom ne doit
// pas effacer la description ou le logo existants)
router.put('/:shopId', verifyToken, asyncHandler(async (req, res, next) => {
  const { name, description, tagline, logo, banner, category, welcomeMessage, themeColor, themeColor2 } = req.body;

  const shop = await db.oneOrNone(
    `UPDATE shops SET
       name = COALESCE($1, name),
       description = COALESCE($2, description),
       tagline = COALESCE($3, tagline),
       logo = COALESCE($4, logo),
       banner = COALESCE($5, banner),
       category = COALESCE($6, category),
       welcome_message = COALESCE($7, welcome_message),
       theme_color = COALESCE($8, theme_color),
       theme_color2 = COALESCE($9, theme_color2)
     WHERE id = $10 AND user_id = $11
     RETURNING id, user_id as "userId", name, slug, description, tagline, logo, banner, category, welcome_message as "welcomeMessage",
               theme_color as "themeColor", theme_color2 as "themeColor2"`,
    [name, description, tagline, logo, banner, category, welcomeMessage, themeColor, themeColor2, req.params.shopId, req.user.userId]
  );
  if (!shop) throw new AppError('Boutique introuvable ou non autorisee', 403);

  res.json({ success: true, message: 'Shop updated', data: { shop } });
}));

export default router;