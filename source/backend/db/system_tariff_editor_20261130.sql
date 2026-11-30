-- A manually approved settlement amount belongs to a single system/tier.
-- A prior authorized value cannot authorize a different amount saved by an older editor.
ALTER TABLE product_ownership_prices ADD COLUMN IF NOT EXISTS approved_manual_list_price numeric(12,2)
 CHECK (approved_manual_list_price IS NULL OR (approved_manual_list_price >= 0 AND scope='sector' AND owner_key <> 'commerce-engine' AND mode IN ('rent','copy','code')));

-- Absent row preserves the historical card headline (licensed copy).
CREATE TABLE IF NOT EXISTS system_card_tariff_preferences (
  system_slug text PRIMARY KEY CHECK (system_slug <> 'commerce-engine'),
  mode text NOT NULL CHECK(mode IN ('rent','copy','code'))
);
