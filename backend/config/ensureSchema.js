import db from './database.js';

// Ajoute au démarrage les colonnes de confidentialité si elles manquent (instructions additives, rejouables sans risque)
export async function ensureSchema() {
  for (const sql of [
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS show_online BOOLEAN NOT NULL DEFAULT true',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS read_receipts BOOLEAN NOT NULL DEFAULT true',
    'ALTER TABLE messages ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ'
  ]) {
    try { await db.none(sql); } catch (e) { console.error('[schema]', e.message); }
  }
}
