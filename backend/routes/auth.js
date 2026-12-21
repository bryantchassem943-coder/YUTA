import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { verifyToken } from '../middleware/auth.js';
import db from '../config/database.js';
import { sendWelcomeEmail } from '../services/emailService.js';
import { normalizePhone } from '../utils/validators.js';
import { sendTeamWelcome } from '../services/teamWelcome.js';

const router = express.Router();

const generateToken = (userId, email, userType) => {
  return jwt.sign({ userId, email, userType }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

router.post('/register', asyncHandler(async (req, res) => {
  const {
    firstName, lastName, email: rawEmail, phone, password, country, userType = 'buyer',
    // Champs optionnels envoyes par create-shop.html quand userType === 'seller'
    shop_name, shop_slug, category, shop_description, shop_color
  } = req.body;

  const email = String(rawEmail || '').trim().toLowerCase() || null;
  const phoneNorm = normalizePhone(phone);
  if (!firstName || !password || (!email && !phoneNorm)) throw new AppError('Prénom, mot de passe et numéro de téléphone requis', 400);
  if (phone && !phoneNorm) throw new AppError('Numéro invalide : utilise le format international (ex. +237690000000)', 400);
  if (userType === 'seller' && !email) throw new AppError('Une adresse e-mail est requise pour créer une boutique', 400);
  if (String(password).length < 8) throw new AppError('Mot de passe trop court (8 caracteres minimum)', 400);
  if (!['buyer', 'seller'].includes(userType)) throw new AppError('Type de compte invalide', 400);

  const existing = await db.oneOrNone('SELECT id FROM users WHERE (email IS NOT NULL AND lower(email) = $1) OR (phone IS NOT NULL AND phone = $2)', [email, phoneNorm]);
  if (existing) throw new AppError('Un compte existe déjà avec ce numéro ou cet e-mail', 409);

  // Si c'est un vendeur, le nom de boutique est requis pour creer le compte
  if (userType === 'seller' && !shop_name) {
    throw new AppError('Le nom de la boutique est requis pour un compte vendeur', 400);
  }

  const hash = await bcrypt.hash(password, 10);

  // Tout se passe dans une seule transaction : si la creation de la boutique
  // echoue (slug deja pris par ex.), le compte utilisateur n'est pas cree non plus.
  const result = await db.tx(async t => {
    const user = await t.one(
      `INSERT INTO users (first_name, last_name, email, phone, password, country, user_type, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id, first_name, last_name, email, user_type`,
      [firstName, lastName, email, phoneNorm, hash, country, userType]
    );

    let shop = null;
    if (userType === 'seller') {
      const baseSlug = (shop_slug || shop_name).toLowerCase().replace(/\s+/g, '-').substring(0, 200);

      // Garantit l'unicite du slug meme si deux vendeurs choisissent le meme nom
      let slug = baseSlug;
      let suffix = 1;
      while (await t.oneOrNone('SELECT id FROM shops WHERE slug = $1', [slug])) {
        slug = `${baseSlug}-${suffix++}`;
      }

      shop = await t.one(
        `INSERT INTO shops (user_id, name, slug, description, category, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         RETURNING id, user_id as "userId", name, slug, description, category, tier, is_verified as "isVerified"`,
        [user.id, shop_name, slug, shop_description || null, category || null]
      );
    }

    return { user, shop };
  });

  const { user, shop } = result;
  const token = generateToken(user.id, user.email, user.user_type);

  if (user.email) sendWelcomeEmail({ email: user.email, firstName: user.first_name }).catch(() => {});
  sendTeamWelcome(user.id, user.first_name);

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        userType: user.user_type,
        shopId: shop ? shop.id : null,
        shopSlug: shop ? shop.slug : null
      },
      token
    }
  });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const ident = String(req.body.identifier || req.body.email || '').trim();
  const email = ident.toLowerCase();
  const { password } = req.body;
  if (!ident || !password) throw new AppError('Numéro (ou e-mail) et mot de passe requis', 400);
  const byMail = ident.includes('@');
  const loginMail = byMail ? email : null;
  const loginPhone = byMail ? null : normalizePhone(ident);

  const user = await db.oneOrNone(
    'SELECT id, first_name, last_name, email, password, user_type FROM users WHERE ($1::text IS NOT NULL AND lower(email) = $1) OR ($2::text IS NOT NULL AND phone = $2) LIMIT 1',
    [loginMail, loginPhone]
  );
  if (!user) throw new AppError('Numéro (ou e-mail) ou mot de passe incorrect', 401);

  const match = await bcrypt.compare(password, user.password);
  if (!match) throw new AppError('Numéro (ou e-mail) ou mot de passe incorrect', 401);

  // On recupere la boutique si l'utilisateur en a une (vendeur deja inscrit avant ce fix,
  // ou simplement pour remplir shopId a chaque connexion)
  const shop = await db.oneOrNone('SELECT id, slug FROM shops WHERE user_id = $1', [user.id]);

  const token = generateToken(user.id, user.email, user.user_type);

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        userType: user.user_type,
        shopId: shop ? shop.id : null,
        shopSlug: shop ? shop.slug : null
      },
      token
    }
  });
}));

router.get('/me', verifyToken, asyncHandler(async (req, res) => {
  const user = await db.oneOrNone(
    'SELECT id, first_name, last_name, email, phone, country, user_type, avatar, is_verified FROM users WHERE id = $1',
    [req.user.userId]
  );
  if (!user) throw new AppError('User not found', 404);

  const shop = await db.oneOrNone('SELECT id, slug FROM shops WHERE user_id = $1', [req.user.userId]);

  res.json({ success: true, data: { user: { ...user, shopId: shop ? shop.id : null, shopSlug: shop ? shop.slug : null } } });
}));

router.post('/logout', verifyToken, asyncHandler(async (req, res) => {
  res.json({ success: true, message: 'Logged out' });
}));

export default router;
