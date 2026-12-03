-- Applied to mabar-db; runtime credentials remain in the database, never source control.
BEGIN;
CREATE TABLE mabar.runtime_secrets (id integer PRIMARY KEY CHECK(id=1), auth_secret text NOT NULL);
INSERT INTO mabar.runtime_secrets VALUES (1, replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''));
CREATE TABLE mabar.request_limits (bucket text PRIMARY KEY, hits integer NOT NULL CHECK(hits>0), expires_at timestamptz NOT NULL);
CREATE INDEX idx_request_limits_expiry ON mabar.request_limits(expires_at);
ALTER TABLE mabar.runtime_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE mabar.request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mabar.runtime_secrets,mabar.request_limits FROM PUBLIC,anon,authenticated;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES ('mabar-private','mabar-private',false,5242880,ARRAY['image/jpeg','image/png','image/webp']) ON CONFLICT (id) DO NOTHING;
COMMIT;