import crypto from 'crypto';
import db from '../config/database.js';

const ids = v => String(v || '').split(',').map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n > 0);
const staff = () => new Set([...ids(process.env.TEAM_USER_ID), ...ids(process.env.ADMIN_USER_IDS)]);

/* Règle : on peut écrire à quelqu'un seulement si
   - il est dans nos contacts (numéro saisi, invitation acceptée, lien d'invitation), ou on est dans les siens ;
   - ou il nous a déjà écrit (on peut répondre) ;
   - ou c'est un vendeur (boutique) : les acheteurs doivent pouvoir le contacter ;
   - ou c'est l'équipe / un administrateur (support).
   Un blocage l'emporte toujours. */
export async function canMessage(from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return { ok: false, reason: 'invalid' };
  const r = await db.one(
    `SELECT
       EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = $2 AND blocked_id = $1) AS blocked,
       EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2) AS i_blocked,
       EXISTS (SELECT 1 FROM contacts WHERE (user_id = $1 AND contact_id = $2) OR (user_id = $2 AND contact_id = $1)) AS contact,
       EXISTS (SELECT 1 FROM messages WHERE sender_id = $2 AND receiver_id = $1) AS replied,
       EXISTS (SELECT 1 FROM shops WHERE user_id = $2) AS seller,
       EXISTS (SELECT 1 FROM users WHERE id = $2 AND dm_policy = 'everyone') AS open`, [from, to]);
  if (r.blocked || r.i_blocked) return { ok: false, reason: 'blocked' };
  if (r.contact || r.replied || r.seller || r.open || staff().has(to)) return { ok: true };
  return { ok: false, reason: 'not_contact' };
}

export const NOT_CONTACT_MSG = 'Tu ne peux pas écrire à cette personne : ajoute son numéro ou envoie-lui une invitation et attends qu’elle l’accepte.';

export async function addContactPair(a, b) {
  await db.none('INSERT INTO contacts (user_id, contact_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING', [a, b]);
}

/* Lien d'invitation signé : seul le titulaire du compte peut en obtenir un valide (id.signature) */
const sig = id => crypto.createHmac('sha256', process.env.JWT_SECRET).update('invite:' + id).digest('hex').slice(0, 20);
export const inviteCode = id => id + '.' + sig(id);
export function parseInvite(code) {
  const m = /^(\d{1,9})\.([a-f0-9]{20})$/.exec(String(code || ''));
  if (!m) return null;
  const a = Buffer.from(m[2]), b = Buffer.from(sig(m[1]));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? Number(m[1]) : null;
}
