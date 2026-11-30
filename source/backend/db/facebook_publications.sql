BEGIN;
SELECT pg_advisory_xact_lock(hashtext('facebook-publication-schema'));
CREATE TABLE IF NOT EXISTS facebook_publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('package','system')),
 item_key text NOT NULL,
 digest text NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','published','unconfirmed')),
 post_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(kind,item_key,digest)
);
ALTER TABLE facebook_publications ADD COLUMN IF NOT EXISTS photo_id text CHECK(photo_id ~ '^[1-9][0-9]{4,31}$');
COMMIT;
