-- Contacts, invitations, blocages, photo de groupe.
-- Additif et rejouable : appliqué au démarrage par config/ensureSchema.js.

-- Carnet de contacts : « user_id peut écrire à contact_id » (créé via le numéro, une invitation acceptée ou un lien d'invitation)
CREATE TABLE IF NOT EXISTS contacts (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, contact_id),
  CHECK (user_id <> contact_id)
);
CREATE INDEX IF NOT EXISTS contacts_contact_idx ON contacts(contact_id);

-- Invitations en attente (la personne invitée accepte ou refuse)
CREATE TABLE IF NOT EXISTS contact_requests (
  id          SERIAL PRIMARY KEY,
  from_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note        TEXT,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  CHECK (from_id <> to_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS contact_requests_pair ON contact_requests(from_id, to_id);
CREATE INDEX IF NOT EXISTS contact_requests_to_idx ON contact_requests(to_id, status);

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);

-- Photo de groupe (image Cloudinary)
ALTER TABLE chat_groups ADD COLUMN IF NOT EXISTS avatar TEXT;

-- Notifications push (Web Push) : un abonnement par appareil
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS schema_flags (name TEXT PRIMARY KEY, done_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
