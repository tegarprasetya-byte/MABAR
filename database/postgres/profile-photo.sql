ALTER TABLE mabar.users ADD COLUMN IF NOT EXISTS foto_profil varchar(255) NOT NULL DEFAULT '/images/default-avatar.svg';
