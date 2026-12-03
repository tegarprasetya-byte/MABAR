-- Payment simulations are explicitly recorded; previous payment records remain unchanged.
ALTER TABLE mabar.pembayaran ADD COLUMN IF NOT EXISTS is_simulation boolean NOT NULL DEFAULT false;
