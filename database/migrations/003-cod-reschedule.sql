-- Apply to a backed-up local MySQL database before using new COD endpoints. Do not run db:setup on existing data.
ALTER TABLE informasi_cod ADD COLUMN change_reason VARCHAR(500) NULL, ADD COLUMN revision INT NOT NULL DEFAULT 1;
