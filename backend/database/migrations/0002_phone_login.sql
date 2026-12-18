-- Connexion par numéro : l'e-mail devient facultatif (obligatoire seulement pour créer une boutique, vérifié côté API)
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_phone_key ON users (phone) WHERE phone IS NOT NULL;
