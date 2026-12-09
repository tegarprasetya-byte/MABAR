-- Run once against the existing local MySQL database after backup.
ALTER TABLE users ADD COLUMN foto_profil VARCHAR(255) NOT NULL DEFAULT '/images/default-avatar.svg';
