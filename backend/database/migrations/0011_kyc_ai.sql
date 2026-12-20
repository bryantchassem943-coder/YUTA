-- KYC analysé par l'IA : décision, confiance, raisons, données lues sur la pièce
ALTER TABLE IF EXISTS kyc_submissions ADD COLUMN IF NOT EXISTS ai_decision   TEXT;
ALTER TABLE IF EXISTS kyc_submissions ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC;
ALTER TABLE IF EXISTS kyc_submissions ADD COLUMN IF NOT EXISTS ai_reasons    TEXT;
ALTER TABLE IF EXISTS kyc_submissions ADD COLUMN IF NOT EXISTS ai_extracted  JSONB;
ALTER TABLE IF EXISTS kyc_submissions ADD COLUMN IF NOT EXISTS ai_checked_at TIMESTAMPTZ;
