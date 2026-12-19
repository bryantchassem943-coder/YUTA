import db from '../config/database.js';

// Réactions regroupées par message : [{ emoji, count, mine }] triées par popularité
export async function reactionsFor(kind, ids, uid) {
  const out = new Map();
  const list = [...new Set((ids || []).filter(Number.isInteger))];
  if (!list.length) return out;
  const rows = await db.manyOrNone('SELECT message_id, emoji, user_id FROM message_reactions WHERE kind = $1 AND message_id = ANY($2::int[])', [kind, list]);
  const byMsg = new Map();
  for (const r of rows) {
    const m = byMsg.get(r.message_id) || new Map();
    const e = m.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false };
    e.count++; if (r.user_id === uid) e.mine = true;
    m.set(r.emoji, e); byMsg.set(r.message_id, m);
  }
  for (const [id, m] of byMsg) out.set(id, [...m.values()].sort((a, b) => b.count - a.count));
  return out;
}
