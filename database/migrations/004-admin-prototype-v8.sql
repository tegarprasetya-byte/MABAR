-- MySQL 8 / MariaDB legacy local DB only. Run once on existing schema after backup.
-- Do not run the destructive database/schema.sql on an existing database.
ALTER TABLE reports ADD COLUMN source VARCHAR(12) NULL,
  ADD COLUMN reviewed_at DATETIME NULL,
  ADD COLUMN reviewed_by INT NULL,
  ADD CONSTRAINT fk_reports_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL;
UPDATE reports SET source=CASE WHEN order_id IS NOT NULL THEN 'Transaksi' WHEN product_id IS NOT NULL THEN 'Produk' ELSE NULL END WHERE source IS NULL;
CREATE TABLE IF NOT EXISTS product_moderation_history (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  product_id VARCHAR(40) NULL,
  product_ref VARCHAR(40) NOT NULL,
  admin_id INT NULL,
  report_id VARCHAR(40) NULL,
  action VARCHAR(25) NOT NULL,
  previous_status VARCHAR(15) NOT NULL,
  next_status VARCHAR(15) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE SET NULL,
  INDEX moderation_product_history_idx(product_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX reports_reported_decision_idx ON reports(reported_user_id,decision);
CREATE INDEX reports_product_source_decision_idx ON reports(product_id,source,decision);
ALTER TABLE products ALTER COLUMN status SET DEFAULT 'Baru';
ALTER TABLE reports ALTER COLUMN sanction SET DEFAULT 'Tidak Ada Sanksi';
