import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './database.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../database/migrations');
const run = f => db.none(fs.readFileSync(path.join(dir, f), 'utf8'));

// Applique au démarrage les migrations additives (colonnes, tables, index). Elles sont rejouables sans risque :
// le serveur se met donc à jour tout seul, sans passer par le SQL Editor de Supabase (qui reste possible).
export async function ensureSchema() {
  for (const file of ['0006_privacy.sql', '0007_social.sql', '0008_contacts.sql', '0009_directory.sql', '0010_directory_default.sql', '0011_kyc_ai.sql', '0012_fcm.sql']) {
    try { await run(file); } catch (e) { console.error('[schema]', file, e.message); }
  }
  // Reprise des conversations existantes en contacts : une seule fois
  try {
    const done = await db.oneOrNone("SELECT 1 AS ok FROM schema_flags WHERE name = 'contacts_backfill_0008'");
    if (!done) await run('0008_contacts_backfill.sql');
  } catch (e) { console.error('[schema] backfill contacts', e.message); }
}
