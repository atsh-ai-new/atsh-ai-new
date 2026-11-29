BEGIN;
SELECT pg_advisory_xact_lock(hashtext('studio-owner-reference-schema'));
CREATE TABLE IF NOT EXISTS studio_owner_reference_outfits (
  character_id text NOT NULL,
  slot smallint NOT NULL CHECK (slot BETWEEN 0 AND 4),
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  PRIMARY KEY (character_id, slot)
);
CREATE TABLE IF NOT EXISTS studio_owner_reference_images (
  character_id text NOT NULL,
  slot smallint NOT NULL,
  angle smallint NOT NULL CHECK (angle BETWEEN 0 AND 315 AND angle % 45 = 0),
  data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 2097152),
  revision uuid NOT NULL,
  PRIMARY KEY (character_id, slot, angle),
  FOREIGN KEY (character_id, slot) REFERENCES studio_owner_reference_outfits(character_id, slot) ON DELETE CASCADE
);
COMMIT;
