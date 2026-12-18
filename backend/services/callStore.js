import db from '../config/database.js';

// Accès base de données du gestionnaire d'appels
export const callStore = {
  async canDm(a, b) {
    return !!(await db.oneOrNone(
      'SELECT 1 AS ok FROM messages WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1) LIMIT 1', [a, b]));
  },
  async group(id) {
    if (!Number.isInteger(id) || id < 1) return null;
    const g = await db.oneOrNone('SELECT id, name FROM chat_groups WHERE id = $1', [id]);
    if (!g) return null;
    const m = await db.manyOrNone('SELECT user_id FROM group_members WHERE group_id = $1', [id]);
    return { ...g, members: m.map(x => x.user_id) };
  },
  async user(id) {
    const u = await db.one('SELECT id, first_name, last_name, avatar FROM users WHERE id = $1', [id]);
    return { id: u.id, name: `${u.first_name} ${u.last_name || ''}`.trim(), avatar: u.avatar };
  },
  async saveHistory({ call, status, seconds }) {
    const content = `::call::${call.mode}:${status}:${seconds}`;
    if (call.type === 'dm') {
      await db.none('INSERT INTO messages (sender_id, receiver_id, content) VALUES ($1, $2, $3)', [call.starter, call.dmPeer, content]);
    } else {
      await db.none('INSERT INTO group_messages (group_id, sender_id, content) VALUES ($1, $2, $3)', [call.group.id, call.starter, content]);
    }
  }
};
