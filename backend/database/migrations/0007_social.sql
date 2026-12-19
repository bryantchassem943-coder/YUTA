-- Lot social : Vibes (photos, commentaires, abonnements, favoris, signaux d'usage), discussions (épingle, archive, favoris, silencieux),
-- réactions, stickers perso, réponses aux Moments, lien d'invitation de groupe, dernière connexion.
-- Entièrement additif et rejouable : appliqué aussi automatiquement au démarrage du serveur.

-- ===== Vibes : photos et vidéos dans le même fil =====
ALTER TABLE videos ADD COLUMN IF NOT EXISTS kind   TEXT    NOT NULL DEFAULT 'video';
ALTER TABLE videos ADD COLUMN IF NOT EXISTS shares INTEGER NOT NULL DEFAULT 0;
DO $$ BEGIN
  ALTER TABLE videos ADD CONSTRAINT videos_kind_check CHECK (kind IN ('video', 'image'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS video_comments (
  id         SERIAL PRIMARY KEY,
  video_id   INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS video_comments_idx ON video_comments(video_id, created_at);

CREATE TABLE IF NOT EXISTS video_favs (
  video_id   INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (video_id, user_id)
);
CREATE INDEX IF NOT EXISTS video_favs_user_idx ON video_favs(user_id, created_at DESC);

-- Ce que chacun regarde : part regardée (0 à 1) et saut rapide. Sert au classement « Pour toi ».
CREATE TABLE IF NOT EXISTS video_signals (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id   INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  watched    REAL    NOT NULL DEFAULT 0,
  skipped    BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, video_id)
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followed_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);
CREATE INDEX IF NOT EXISTS follows_followed_idx ON follows(followed_id);

-- ===== Discussions : épingler, archiver, favoris, silencieux (synchronisé entre appareils) =====
CREATE TABLE IF NOT EXISTS chat_prefs (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind      TEXT    NOT NULL CHECK (kind IN ('dm', 'group', 'ai')),
  target_id INTEGER NOT NULL,
  pinned_at TIMESTAMPTZ,
  archived  BOOLEAN NOT NULL DEFAULT false,
  favorite  BOOLEAN NOT NULL DEFAULT false,
  muted     BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, kind, target_id)
);

-- ===== Réactions emoji sur les messages (privés et groupes) =====
CREATE TABLE IF NOT EXISTS message_reactions (
  kind       TEXT    NOT NULL CHECK (kind IN ('dm', 'group')),
  message_id INTEGER NOT NULL,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT    NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (kind, message_id, user_id)
);
CREATE INDEX IF NOT EXISTS message_reactions_msg_idx ON message_reactions(kind, message_id);

-- ===== Stickers créés par les utilisateurs (l'image est sur Cloudinary) =====
CREATE TABLE IF NOT EXISTS user_stickers (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS user_stickers_user_idx ON user_stickers(user_id, created_at DESC);

-- ===== Réponse à un Moment : le message garde un aperçu du Moment cité =====
ALTER TABLE messages ADD COLUMN IF NOT EXISTS meta JSONB;

-- ===== Invitation de groupe par lien =====
ALTER TABLE chat_groups ADD COLUMN IF NOT EXISTS invite_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS chat_groups_invite_key ON chat_groups(invite_code) WHERE invite_code IS NOT NULL;

-- ===== Tableau de bord admin : dernière connexion =====
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

-- ===== Sécurité : l'API publique de Supabase ne voit aucune de ces tables =====
ALTER TABLE video_comments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_favs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_signals     ENABLE ROW LEVEL SECURITY;
ALTER TABLE follows           ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_prefs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_stickers     ENABLE ROW LEVEL SECURITY;
