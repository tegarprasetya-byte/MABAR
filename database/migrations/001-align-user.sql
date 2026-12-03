-- Run on a BACKUP COPY of the existing MABAR database, never schema.sql.
-- Retain the historical prodi column on the original database.
-- The application no longer reads or writes it.
CREATE TABLE IF NOT EXISTS password_reset_codes (
 user_id INT PRIMARY KEY,
 code_hash CHAR(64) NOT NULL,
 expires_at DATETIME NOT NULL,
 attempts INT NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
