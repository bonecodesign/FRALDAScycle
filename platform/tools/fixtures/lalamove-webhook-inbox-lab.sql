-- Disposable PostgreSQL lab only. Apply after lalamove-order-journal-lab.sql.
-- Do not apply to hosted database or expose through the Data API.
CREATE TABLE fc_lalamove_sandbox_private.webhook_inbox (
  signed_digest text PRIMARY KEY CHECK (signed_digest ~ '^[a-f0-9]{64}$'),
  raw_digest text NOT NULL CHECK (raw_digest ~ '^[a-f0-9]{64}$'),
  order_id text NOT NULL REFERENCES fc_lalamove_sandbox_private.bound_order(order_id),
  received_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON fc_lalamove_sandbox_private.webhook_inbox FROM PUBLIC;
-- Future receiver role: USAGE on schema, SELECT on bound_order,
-- SELECT and INSERT on webhook_inbox only. No updates, deletes or other writes.
