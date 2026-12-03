-- Apply ONCE on a verified backup copy; do not run on the original database.
ALTER TABLE barters
  ADD COLUMN proposer_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN owner_confirmed TINYINT(1) NOT NULL DEFAULT 0;
-- Inspect legacy accepted offers before migration to reservations; do not guess the outcome.
SELECT id, target_product_id, offered_product_id FROM barters WHERE status = 'accepted';
SELECT id FROM informasi_cod WHERE (barter_id IS NULL) = (transaksi_id IS NULL);
