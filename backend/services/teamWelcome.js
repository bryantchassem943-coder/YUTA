import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import db from '../config/database.js';

let teamId = null;
// Compte « Équipe Lifetime » : TEAM_USER_ID si défini, sinon compte système créé une fois (mot de passe aléatoire, non connectable).
async function getTeamId() {
  if (teamId) return teamId;
  if (/^\d+$/.test(process.env.TEAM_USER_ID || '')) return (teamId = Number(process.env.TEAM_USER_ID));
  const found = await db.oneOrNone("SELECT id FROM users WHERE user_type = 'team' ORDER BY id LIMIT 1");
  if (found) {
    await db.none("UPDATE users SET first_name = 'Lifetime', last_name = NULL, avatar = '/icons/icon-192.png', is_verified = true WHERE id = $1 AND user_type = 'team'", [found.id]);
    return (teamId = found.id);
  }
  const hash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
  await db.none(
    `INSERT INTO users (first_name, last_name, email, password, user_type, is_verified, avatar, created_at)
     VALUES ('Lifetime', NULL, 'equipe@lamello.invalid', $1, 'team', true, '/icons/icon-192.png', NOW()) ON CONFLICT DO NOTHING`, [hash]);
  const row = await db.one("SELECT id FROM users WHERE lower(email) = 'equipe@lamello.invalid'");
  return (teamId = row.id);
}

export async function sendTeamWelcome(userId, firstName) {
  try {
    const id = await getTeamId();
    if (!id || id === userId) return;
    const text = `Bienvenue sur Lifetime, ${firstName} !\n\nIci tu peux discuter avec tes amis, découvrir et acheter des produits, et vendre sans créer de site.\n\n• Invite tes amis depuis Profil → Inviter des amis\n• Écris-nous ici si tu as une question.\n\nParle. Partage. Vends.`;
    await db.none('INSERT INTO messages (sender_id, receiver_id, content, created_at) VALUES ($1, $2, $3, NOW())', [id, userId, text]);
  } catch (e) { console.error('[team-welcome]', e.message); }
}
