import {sealChildDeletionJournal,openChildDeletionJournal} from '../packages/contracts/child-deletion-journal.js';

// Preparation only. Not called by HTTP, workers, or the production restore CLI.
// The locks serialize capture against profile writes and outbox writes for this
// source transaction. A later deletion is intentionally NOT covered.
export async function captureChildDeletionJournal(database,{sourceId,backupSha256,key}){
  return database.transaction(async client=>{
    await client.query('LOCK TABLE public.child_profiles IN SHARE MODE');
    await client.query('LOCK TABLE fc_child_privacy.deletion_outbox IN SHARE MODE');
    const coveredThrough=(await client.query('SELECT clock_timestamp() AS covered_through')).rows[0].covered_through.toISOString();
    const rows=(await client.query('SELECT profile_id,recorded_at FROM fc_child_privacy.deletion_outbox ORDER BY profile_id LIMIT 75001')).rows;
    return {coveredThrough,...sealChildDeletionJournal({sourceId,backupSha256,coveredThrough,key,
      events:rows.map(row=>({profileId:row.profile_id,recordedAt:row.recorded_at.toISOString()}))})};
  });
}

// Only for a separately provisioned quarantined restore. The database name
// guard is an additional safety check, NOT proof of isolation or authorization.
// The independently trusted checkpoint must be obtained by the caller, not
// reconstructed from the artifact. No release/activation flag is returned.
export async function replayChildDeletionJournal(database,{artifact,key,checkpoint,expectedQuarantinedDatabase}){
  if(typeof expectedQuarantinedDatabase!=='string'||!/^fc_child_restore_[a-z0-9_]{1,40}$/.test(expectedQuarantinedDatabase)){
    throw new Error('CHILD_DELETION_RESTORE_TARGET_INVALID');
  }
  const journal=openChildDeletionJournal({artifact,key,checkpoint});
  return database.transaction(async client=>{
    const name=(await client.query('SELECT current_database() AS name')).rows[0].name;
    if(name!==expectedQuarantinedDatabase)throw new Error('CHILD_DELETION_RESTORE_TARGET_INVALID');
    await client.query('LOCK TABLE public.child_profiles IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE fc_child_privacy.deletion_outbox IN SHARE ROW EXCLUSIVE MODE');
    const ids=journal.events.map(event=>event.profileId);
    const times=journal.events.map(event=>event.recordedAt);
    const updated=await client.query(`UPDATE public.child_profiles p SET
      birth_date=NULL,emoji=NULL,personalization_enabled=false,
      responsibility_suspended_at=NULL,responsibility_previous_personalization=NULL,
      deleted_at=COALESCE(p.deleted_at,e.recorded_at),
      version=p.version+1,updated_at=now()
      FROM unnest($1::uuid[],$2::timestamptz[]) AS e(profile_id,recorded_at)
      WHERE p.id=e.profile_id AND (p.deleted_at IS NULL OR p.birth_date IS NOT NULL OR
        p.emoji IS NOT NULL OR p.personalization_enabled OR p.responsibility_suspended_at IS NOT NULL OR
        p.responsibility_previous_personalization IS NOT NULL)`,[ids,times]);
    // Retain tombstones even for profiles absent from this particular snapshot.
    await client.query(`INSERT INTO fc_child_privacy.deletion_outbox AS existing(profile_id,recorded_at)
      SELECT * FROM unnest($1::uuid[],$2::timestamptz[])
      ON CONFLICT(profile_id) DO UPDATE SET recorded_at=LEAST(existing.recorded_at,EXCLUDED.recorded_at)`,[ids,times]);
    const remaining=(await client.query(`SELECT count(*)::int AS n FROM public.child_profiles
      WHERE id=ANY($1::uuid[]) AND (deleted_at IS NULL OR birth_date IS NOT NULL OR emoji IS NOT NULL
      OR personalization_enabled OR responsibility_suspended_at IS NOT NULL
      OR responsibility_previous_personalization IS NOT NULL)`,[ids])).rows[0].n;
    if(remaining!==0)throw new Error('CHILD_DELETION_RESTORE_REPLAY_INCOMPLETE');
    return Object.freeze({events:ids.length,updated:updated.rowCount,remaining,releaseAllowed:false});
  });
}


// Founder-approved fallback. Run only on an offline restored WORKING copy,
// before any application/dispatcher is connected. The original dump is never
// modified. A resulting tombstone means "do not restore this old UUID", not
// proof of a customer deletion request. It must not be exported to the original
// source. Overall recovery remains non-releasable pending independent gates.
export async function quarantineUnprovenChildRestore(database,{
  backupSha256,expectedQuarantinedDatabase,confirmQuarantine,
}={}){
  if(confirmQuarantine!=='QUARANTINE_UNPROVEN_RESTORE'||
     typeof backupSha256!=='string'||!(/^[0-9a-f]{64}$/).test(backupSha256)||
     typeof expectedQuarantinedDatabase!=='string'||!/^fc_child_restore_[a-z0-9_]{1,40}$/.test(expectedQuarantinedDatabase)){
    throw new Error('CHILD_DELETION_RESTORE_TARGET_INVALID');
  }
  return database.transaction(async client=>{
    const name=(await client.query('SELECT current_database() AS name')).rows[0].name;
    if(name!==expectedQuarantinedDatabase)throw new Error('CHILD_DELETION_RESTORE_TARGET_INVALID');
    await client.query('LOCK TABLE public.child_profiles IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE fc_child_privacy.deletion_outbox IN SHARE ROW EXCLUSIVE MODE');
    await client.query('LOCK TABLE fc_child_privacy.restore_quarantine_receipt IN SHARE ROW EXCLUSIVE MODE');
    const prior=(await client.query('SELECT backup_sha256,quarantined_count FROM fc_child_privacy.restore_quarantine_receipt WHERE singleton=true')).rows[0];
    if(prior){
      // An inherited or conflicting receipt must not be used as evidence for
      // another backup. A same-digest retry never closes later fresh profiles.
      if(prior.backup_sha256!==backupSha256)throw new Error('CHILD_DELETION_RESTORE_RECEIPT_CONFLICT');
      return Object.freeze({quarantined:prior.quarantined_count,alreadyApplied:true,newConsentRequired:true,releaseAllowed:false});
    }
    const changed=await client.query(`UPDATE public.child_profiles SET
      birth_date=NULL,emoji=NULL,personalization_enabled=false,
      responsibility_suspended_at=NULL,responsibility_previous_personalization=NULL,
      deleted_at=COALESCE(deleted_at,now()),recovery_quarantined_at=now(),
      version=version+1,updated_at=now()
      WHERE deleted_at IS NULL OR birth_date IS NOT NULL OR emoji IS NOT NULL OR
        personalization_enabled OR responsibility_suspended_at IS NOT NULL OR
        responsibility_previous_personalization IS NOT NULL`);
    // Hide restored family notices and prevent old lifecycle jobs from being
    // sent after cutover. Do not affect other notices or send anything.
    await client.query(`UPDATE public.account_notices SET read_at=COALESCE(read_at,now())
      WHERE kind IN ('child_profile_change','child_profile_age_limit','child_profile_responsibility','child_data_emergency_access') AND read_at IS NULL`);
    await client.query(`UPDATE public.notification_outbox
      SET status='cancelled',locked_at=NULL,claim_token=NULL,last_error='recovery_quarantine'
      WHERE kind='account_lifecycle_notice' AND status IN ('pending','failed','processing')`);
    const remaining=(await client.query(`SELECT count(*)::int AS n FROM public.child_profiles
      WHERE deleted_at IS NULL OR birth_date IS NOT NULL OR emoji IS NOT NULL OR
        personalization_enabled OR responsibility_suspended_at IS NOT NULL OR
        responsibility_previous_personalization IS NOT NULL`)).rows[0].n;
    if(remaining!==0)throw new Error('CHILD_DELETION_RESTORE_QUARANTINE_INCOMPLETE');
    await client.query(`INSERT INTO fc_child_privacy.restore_quarantine_receipt(backup_sha256,quarantined_count)
      VALUES($1,$2)`,[backupSha256,changed.rowCount]);
    return Object.freeze({quarantined:changed.rowCount,alreadyApplied:false,newConsentRequired:true,releaseAllowed:false});
  });
}
