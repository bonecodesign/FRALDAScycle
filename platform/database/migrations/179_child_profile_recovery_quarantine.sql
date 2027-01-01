-- Founder-approved fallback for a recovered working copy lacking complete
-- deletion coverage. This migration itself does not close or erase profiles.
ALTER TABLE public.child_profiles
  ADD COLUMN recovery_quarantined_at timestamptz,
  ADD CONSTRAINT child_profile_recovery_quarantine_closed CHECK (
    recovery_quarantined_at IS NULL OR (
      deleted_at IS NOT NULL AND birth_date IS NULL AND emoji IS NULL
      AND personalization_enabled=false AND responsibility_suspended_at IS NULL
      AND responsibility_previous_personalization IS NULL
    )
  );

CREATE TABLE fc_child_privacy.restore_quarantine_receipt (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  backup_sha256 text NOT NULL CHECK (backup_sha256 ~ '^[0-9a-f]{64}$'),
  quarantined_count integer NOT NULL CHECK (quarantined_count >= 0),
  completed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON TABLE fc_child_privacy.restore_quarantine_receipt FROM PUBLIC;
ALTER TABLE fc_child_privacy.restore_quarantine_receipt ENABLE ROW LEVEL SECURITY;

COMMENT ON COLUMN public.child_profiles.recovery_quarantined_at IS
  'Closure in recovered working copy due to insufficient deletion coverage; not evidence of a customer deletion request.';
COMMENT ON TABLE fc_child_privacy.restore_quarantine_receipt IS
  'Single isolated recovery receipt. Conflicting or inherited receipt blocks reuse; does not authorize release.';
