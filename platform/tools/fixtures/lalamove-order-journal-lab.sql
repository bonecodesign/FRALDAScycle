-- Lab only: deliberately outside database/migrations. Never apply to hosted DB.
CREATE SCHEMA fc_lalamove_sandbox_private;
REVOKE ALL ON SCHEMA fc_lalamove_sandbox_private FROM PUBLIC;

CREATE TABLE fc_lalamove_sandbox_private.intent (
  slot text PRIMARY KEY CHECK (slot = 'sandbox-order-v1'),
  run_id text NOT NULL CHECK (run_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  quotation_id text NOT NULL CHECK (quotation_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  request_id text NOT NULL UNIQUE CHECK (request_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  reserved_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE fc_lalamove_sandbox_private.bound_order (
  request_id text PRIMARY KEY REFERENCES fc_lalamove_sandbox_private.intent(request_id),
  order_id text NOT NULL UNIQUE CHECK (order_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  bound_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE fc_lalamove_sandbox_private.terminal (
  order_id text PRIMARY KEY REFERENCES fc_lalamove_sandbox_private.bound_order(order_id),
  status text NOT NULL CHECK (status IN ('CANCELED','COMPLETED')),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA fc_lalamove_sandbox_private FROM PUBLIC;
-- Future deployment requires a separately provisioned restricted role;
-- only USAGE on this schema and SELECT/INSERT on these tables, no UPDATE,
-- DELETE, TRUNCATE, DDL or inherited broad privileges.
