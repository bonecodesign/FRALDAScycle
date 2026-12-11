-- FC591: isolated fc_webhook_lab only; apply once after review.
-- No production data, credential, or receipt mutation.
BEGIN;
CREATE TABLE fc_webhook_private.runtime_control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled_until timestamptz NOT NULL
);
INSERT INTO fc_webhook_private.runtime_control(singleton,enabled_until)
 VALUES(true,'-infinity');
REVOKE ALL ON fc_webhook_private.runtime_control FROM PUBLIC;
GRANT SELECT ON fc_webhook_private.runtime_control TO fc_webhook_receiver;
COMMIT;
