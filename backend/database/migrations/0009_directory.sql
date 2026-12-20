-- Annuaire : être trouvé par son nom (désactivé par défaut) et choisir qui peut écrire
ALTER TABLE users ADD COLUMN IF NOT EXISTS discoverable BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS dm_policy TEXT NOT NULL DEFAULT 'contacts';
