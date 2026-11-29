BEGIN;
SELECT pg_advisory_xact_lock(hashtext('customer-contact-preferences-schema'));
CREATE TABLE IF NOT EXISTS customer_contact_preferences (
  customer_account_id uuid PRIMARY KEY REFERENCES customer_accounts(id) ON DELETE CASCADE,
  whatsapp_number varchar(16) NOT NULL CHECK (whatsapp_number ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_consented_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
