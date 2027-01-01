-- Transactional capture for restore protection. The local outbox alone is
-- NOT an independent ledger. No export, retention policy or feature activation
-- is authorized by this migration.
CREATE SCHEMA fc_child_privacy;
REVOKE ALL ON SCHEMA fc_child_privacy FROM PUBLIC;

CREATE TABLE fc_child_privacy.deletion_outbox (
  profile_id uuid PRIMARY KEY,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON TABLE fc_child_privacy.deletion_outbox FROM PUBLIC;
ALTER TABLE fc_child_privacy.deletion_outbox ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE fc_child_privacy.deletion_outbox IS
  'Restricted local deletion tombstones; contains only opaque profile UUID and capture time. Independent authenticated export and retention approval required before activation.';

-- No foreign key to child_profiles/users: a cascading account removal must
-- not erase the tombstone. The trigger runs inside the deleting transaction.
CREATE FUNCTION fc_child_privacy.capture_profile_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO fc_child_privacy.deletion_outbox(profile_id)
      VALUES (OLD.id) ON CONFLICT (profile_id) DO NOTHING;
    RETURN OLD;
  END IF;
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    INSERT INTO fc_child_privacy.deletion_outbox(profile_id)
      VALUES (OLD.id) ON CONFLICT (profile_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION fc_child_privacy.capture_profile_deletion() FROM PUBLIC;

CREATE TRIGGER child_profile_deletion_outbox_capture
  AFTER UPDATE OF deleted_at OR DELETE ON public.child_profiles
  FOR EACH ROW EXECUTE FUNCTION fc_child_privacy.capture_profile_deletion();
