-- Exécuté une seule fois : les personnes qui ont déjà discuté ensemble restent en contact (rien ne casse pour les utilisateurs actuels).
INSERT INTO contacts (user_id, contact_id)
  SELECT DISTINCT m.sender_id, m.receiver_id FROM messages m
  JOIN users a ON a.id = m.sender_id JOIN users b ON b.id = m.receiver_id
  WHERE m.sender_id <> m.receiver_id
ON CONFLICT DO NOTHING;
INSERT INTO contacts (user_id, contact_id)
  SELECT DISTINCT m.receiver_id, m.sender_id FROM messages m
  JOIN users a ON a.id = m.sender_id JOIN users b ON b.id = m.receiver_id
  WHERE m.sender_id <> m.receiver_id
ON CONFLICT DO NOTHING;
INSERT INTO schema_flags (name) VALUES ('contacts_backfill_0008') ON CONFLICT DO NOTHING;
