-- Applied to MABAR Supabase, existing proposals preserved.
ALTER TABLE mabar.informasi_cod ADD COLUMN IF NOT EXISTS change_reason varchar(500), ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;
