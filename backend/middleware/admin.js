import { AppError } from './errorHandler.js';

// Administrateurs : identifiants listés dans ADMIN_USER_IDS (lus à chaque appel, donc pris en compte dès le démarrage)
export const adminIds = () => (process.env.ADMIN_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
export const isAdmin = userId => adminIds().includes(String(userId));
export function verifyAdmin(req, res, next) {
  if (!req.user || !isAdmin(req.user.userId)) return next(new AppError('Accès réservé à l\'administrateur', 403));
  next();
}
