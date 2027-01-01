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
