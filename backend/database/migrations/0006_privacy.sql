-- Confidentialité : présence en ligne, confirmations de lecture
ALTER TABLE users    ADD COLUMN IF NOT EXISTS show_online   BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS read_receipts BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
