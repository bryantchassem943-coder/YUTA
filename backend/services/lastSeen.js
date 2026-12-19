import db from '../config/database.js';

// Dernière connexion (pour « actifs sur 7 jours » du tableau de bord admin) : au plus une écriture par minute et par personne
const last = new Map();
export function touchSeen(userId) {
  const id = Number(userId), now = Date.now();
  if (!Number.isInteger(id) || now - (last.get(id) || 0) < 60000) return;
  last.set(id, now);
  db.none('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [id]).catch(() => {});
}
