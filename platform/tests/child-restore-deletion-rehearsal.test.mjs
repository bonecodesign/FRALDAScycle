import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, createHash } from 'node:crypto';
import { mkdtemp, chmod, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase } from '../database/client.js';
import { migrate } from '../database/migrate.js';
import { createChildProfileRepository } from '../database/child-profile-repository.js';
import { createBackupPlan, createRestorePlan, executeBackupPlan, executeRestorePlan } from '../database/recovery.js';
import { createGuardedRestorePlan, restoreGuardedWorkingCopy } from '../database/guarded-recovery.js';
import { createChildProfileService } from '../apps/api/child-profile-service.js';
import { captureChildDeletionJournal,replayChildDeletionJournal,quarantineUnprovenChildRestore } from '../database/child-deletion-restore.js';
import { nativePostgresTools, withNativeTestPostgres, spawnPostgresTestTool } from '../tools/native-postgres.mjs';

const bin = await nativePostgresTools();
test('isolated restore replays authenticated post-backup deletions without the source database', {
  skip: !bin && !process.env.CI ? 'PostgreSQL temporário indisponível.' : false,
  timeout: 180_000,
}, async () => {
  await withNativeTestPostgres(async databaseUrl => {
    const adminUrl = new URL(databaseUrl);
    assert.equal(adminUrl.hostname, '127.0.0.1');
    assert.equal(adminUrl.pathname, '/postgres');
    const sourceUrl = new URL(adminUrl);
    sourceUrl.pathname = '/fc_child_source_fixture';
    const targetUrl = new URL(adminUrl);
    targetUrl.pathname = '/fc_child_restore_fixture';
    const directory = await mkdtemp(join(tmpdir(), 'fc-child-restore-fixture-'));
    await chmod(directory, 0o700);
    const offDump = join(directory,'independent-fixture');
    await mkdir(offDump,{mode:0o700});
    const dump = join(directory, 'fixture.dump');
    const admin = createDatabase({ databaseUrl: adminUrl.toString(), databaseSsl: false });
    let source,target;
    const spawnImpl = (command, args, options) => spawnPostgresTestTool(bin, command, args, options);
    const env = {
      DATABASE_URL: sourceUrl.toString(),
      RESTORE_DATABASE_URL: targetUrl.toString(),
      DATABASE_DUMP_PATH: dump,
      CONFIRM_DATABASE_RESTORE: 'RESTORE',
    };
    try {
      await admin.query('CREATE DATABASE fc_child_source_fixture');
      source=createDatabase({databaseUrl:sourceUrl.toString(),databaseSsl:false});
      await migrate(source);
      const account='11111111-1111-4111-8111-111111111111';
      await source.query(`INSERT INTO users(id,email,password_hash,display_name,role,adult_declaration_version,adult_declared_at)
        VALUES($1,'restore-fixture@example.test','fixture','Família sintética','customer','FC-AGE-1',now())`,[account]);
      const profiles=createChildProfileRepository(source);
      const create=emoji=>profiles.create({accountId:account,birthDate:'2024-01-01',emoji,consentVersion:'FC-CHILD-PROFILE-1'});
      const removed=await create('🍼'), retained=await create('⭐');
      await executeBackupPlan(createBackupPlan(env), { spawnImpl });
      const backupSha256=(await readFile(dump+'.sha256','utf8')).trim();

      await profiles.remove({accountId:account,profileId:removed.id,expectedVersion:removed.version});
      // This profile was born and deleted after the backup, so it is absent
      // from the restored DB but its tombstone must still be retained.
      const absent=await create('🌙');
      await profiles.remove({accountId:account,profileId:absent.id,expectedVersion:absent.version});
      const key=randomBytes(32);
      const captured=await captureChildDeletionJournal(source,{sourceId:'synthetic-fixture',backupSha256,key});
      await writeFile(join(offDump,'journal.enc'),captured.artifact,{mode:0o600,flag:'wx'});
      // Simulated trusted checkpoint held separately in the test harness.
      // This is local durability, not external provider/custody evidence.
      const checkpoint={sourceId:'synthetic-fixture',backupSha256,minimumCoverageAt:captured.coveredThrough,artifactSha256:captured.artifactSha256};
      await source.close();source=null;
      await admin.query('DROP DATABASE fc_child_source_fixture');
      await admin.query('CREATE DATABASE fc_child_restore_fixture');
      target = createDatabase({ databaseUrl: targetUrl.toString(), databaseSsl: false });
      await executeRestorePlan(createRestorePlan(env), { spawnImpl });
      const restored=()=>target.query('SELECT id,birth_date,emoji,deleted_at,personalization_enabled,version FROM public.child_profiles ORDER BY id').then(result=>result.rows);
      const before=await restored();
      assert.equal(before.length,2);
      assert.ok(before.find(row=>row.id===removed.id).birth_date);
      assert.equal(before.find(row=>row.id===removed.id).personalization_enabled,true);
      const artifact=await readFile(join(offDump,'journal.enc'));
      const options={artifact,key,checkpoint,expectedQuarantinedDatabase:'fc_child_restore_fixture'};
      // Missing coverage proof must leave the database unchanged.
      await assert.rejects(replayChildDeletionJournal(target,{...options,checkpoint:null}),/INVALID/);
      await assert.rejects(replayChildDeletionJournal(target,{...options,expectedQuarantinedDatabase:'fc_child_restore_other'}),/TARGET_INVALID/);
      assert.deepEqual(await restored(),before);
      assert.deepEqual(await replayChildDeletionJournal(target,options),{events:2,updated:1,remaining:0,releaseAllowed:false});
      const after=await restored();
      const closed=after.find(row=>row.id===removed.id);
      assert.equal(closed.birth_date,null);
      assert.equal(closed.emoji,null);
      assert.ok(closed.deleted_at);
      assert.equal(closed.personalization_enabled,false);
      assert.deepEqual(after.find(row=>row.id===retained.id),before.find(row=>row.id===retained.id));
      assert.deepEqual(await replayChildDeletionJournal(target,options),{events:2,updated:0,remaining:0,releaseAllowed:false});
      assert.deepEqual(await restored(),after);
      const tombstones=(await target.query('SELECT profile_id FROM fc_child_privacy.deletion_outbox ORDER BY profile_id')).rows;
      assert.deepEqual(tombstones.map(row=>row.profile_id),[removed.id,absent.id].sort());
      // Now simulate the founder-approved fallback: even an authenticated
      // but potentially incomplete journal cannot release old family profiles.
      await target.query(`INSERT INTO account_notices(user_id,kind,message)
        VALUES($1,'exchange_difference_payment','Unrelated fixture')`,[account]);
      await target.query(`INSERT INTO notification_outbox(kind,recipient,payload,recipient_user_id)
        VALUES('account_lifecycle_notice','restore-fixture@example.test','{"channel":"email","event":"child_profile_age_limit_warning"}'::jsonb,$1)`,[account]);
      const quarantine={backupSha256,expectedQuarantinedDatabase:'fc_child_restore_fixture',confirmQuarantine:'QUARANTINE_UNPROVEN_RESTORE'};
      await assert.rejects(quarantineUnprovenChildRestore(target,{...quarantine,confirmQuarantine:'NO'}),/TARGET_INVALID/);
      assert.deepEqual(await restored(),after);
      assert.deepEqual(await quarantineUnprovenChildRestore(target,quarantine),
        {quarantined:1,alreadyApplied:false,newConsentRequired:true,releaseAllowed:false});
      const rows=(await target.query('SELECT id,birth_date,emoji,deleted_at,recovery_quarantined_at,personalization_enabled FROM child_profiles')).rows;
      assert.ok(rows.every(row=>row.deleted_at&&row.birth_date===null&&row.emoji===null&&row.personalization_enabled===false));
      assert.ok(rows.find(row=>row.id===retained.id).recovery_quarantined_at);
      assert.equal(rows.find(row=>row.id===removed.id).recovery_quarantined_at,null);
      assert.equal((await target.query("SELECT count(*)::int AS n FROM account_notices WHERE kind='child_profile_change' AND read_at IS NULL")).rows[0].n,0);
      assert.equal((await target.query("SELECT count(*)::int AS n FROM account_notices WHERE kind='exchange_difference_payment' AND read_at IS NULL")).rows[0].n,1);
      assert.equal((await target.query("SELECT status FROM notification_outbox WHERE kind='account_lifecycle_notice'")).rows[0].status,'cancelled');
      // The feature remains off in production. Enable it only in this fixture
      // to prove that the existing explicit consent path creates a new UUID.
      const service=createChildProfileService(createChildProfileRepository(target),{featureEnabled:true,now:()=>new Date('2027-01-01T12:00:00Z')});
      const actor={id:account,role:'customer',adultDeclared:true};
      assert.deepEqual(await service.list(actor),[]);
      assert.deepEqual(await service.personalizationSignals(actor),[]);
      const input={birthDate:'2024-01-01',emoji:'⭐',consentVersion:'FC-CHILD-PROFILE-1',personalizationEnabled:true};
      await assert.rejects(service.create(actor,{...input,consentConfirmed:false}),error=>error.code==='child_profile_consent_required');
      await assert.rejects(service.update(actor,retained.id,{birthDate:input.birthDate,emoji:input.emoji,expectedVersion:retained.version}),error=>error.code==='child_profile_not_found');
      const fresh=await service.create(actor,{...input,consentConfirmed:true});
      assert.ok(![removed.id,retained.id,absent.id].includes(fresh.id));
      assert.deepEqual((await service.list(actor)).map(row=>row.id),[fresh.id]);
      assert.deepEqual(await quarantineUnprovenChildRestore(target,quarantine),
        {quarantined:1,alreadyApplied:true,newConsentRequired:true,releaseAllowed:false});
      await assert.rejects(quarantineUnprovenChildRestore(target,{...quarantine,backupSha256:'f'.repeat(64)}),/RECEIPT_CONFLICT/);
      assert.deepEqual((await service.list(actor)).map(row=>row.id),[fresh.id]);
      assert.equal((await target.query('SELECT count(*)::int AS n FROM child_profile_consent_evidence WHERE child_profile_id=$1',[fresh.id])).rows[0].n,1);
      // The historical dump was read but never modified by the fallback.
      assert.equal((await readFile(dump+'.sha256','utf8')).trim(),backupSha256);
      assert.equal(createHash('sha256').update(await readFile(dump)).digest('hex'),backupSha256);

      // Exercise the actual CLI's orchestration against a different fresh
      // disposable target, using the same fixture dump, without any journal.
      await target.close(); target=null;
      await admin.query('CREATE DATABASE fc_child_restore_guarded');
      const guardedUrl=new URL(adminUrl);
      guardedUrl.pathname='/fc_child_restore_guarded';
      const guardedEnv={...env,RESTORE_DATABASE_URL:guardedUrl.toString(),
        CONFIRM_UNPROVEN_CHILD_RESTORE:'QUARANTINE_UNPROVEN_RESTORE',
        CONFIRM_GUARDED_RESTORE_TARGET:`127.0.0.1:${guardedUrl.port||5432}/fc_child_restore_guarded`};
      assert.throws(()=>createGuardedRestorePlan({...guardedEnv,NODE_ENV:'production'}),/CONFIRMATION_REQUIRED/);
      assert.throws(()=>createGuardedRestorePlan({...guardedEnv,CONFIRM_GUARDED_RESTORE_TARGET:'wrong'}),/TARGET_INVALID/);
      assert.throws(()=>createGuardedRestorePlan({...guardedEnv,DATABASE_URL:guardedUrl.toString()}),/different/);
      assert.throws(()=>createGuardedRestorePlan({...guardedEnv,
        RESTORE_DATABASE_URL:guardedUrl.toString().replace('127.0.0.1','localhost')}),/TARGET_INVALID/);
      const result=await restoreGuardedWorkingCopy(guardedEnv,{spawnImpl});
      assert.deepEqual(result,{workingCopyPrepared:true,oldProfilesQuarantined:2,newConsentRequired:true,releaseAllowed:false});
      target=createDatabase({databaseUrl:guardedUrl.toString(),databaseSsl:false});
      const guardedRows=(await target.query('SELECT id,birth_date,emoji,deleted_at,recovery_quarantined_at,personalization_enabled FROM child_profiles')).rows;
      assert.equal(guardedRows.length,2);
      assert.ok(guardedRows.every(row=>row.deleted_at&&row.recovery_quarantined_at&&row.birth_date===null&&row.emoji===null&&row.personalization_enabled===false));
      const receipt=(await target.query('SELECT backup_sha256,quarantined_count FROM fc_child_privacy.restore_quarantine_receipt')).rows;
      assert.deepEqual(receipt,[{backup_sha256:backupSha256,quarantined_count:2}]);
      // A second CLI run cannot overwrite an already restored database, even
      // with the original confirmation; later work stays preserved.
      await target.close();target=null;
      await assert.rejects(restoreGuardedWorkingCopy(guardedEnv,{spawnImpl:()=>{
        throw new Error('must not spawn pg_restore against populated target');
      }}),/NOT_FRESH_OR_OFFLINE/);
      assert.equal(createHash('sha256').update(await readFile(dump)).digest('hex'),backupSha256);


    } finally {
      if (target) await target.close();
      if (source) await source.close();
      await admin.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
