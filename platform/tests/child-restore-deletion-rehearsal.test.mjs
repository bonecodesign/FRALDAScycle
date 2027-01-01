import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { mkdtemp, chmod, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase } from '../database/client.js';
import { migrate } from '../database/migrate.js';
import { createChildProfileRepository } from '../database/child-profile-repository.js';
import { createBackupPlan, createRestorePlan, executeBackupPlan, executeRestorePlan } from '../database/recovery.js';
import { captureChildDeletionJournal,replayChildDeletionJournal } from '../database/child-deletion-restore.js';
import { nativePostgresTools, withNativeTestPostgres, spawnPostgresTestTool } from '../tools/native-postgres.mjs';

const bin = await nativePostgresTools();
test('isolated restore replays authenticated post-backup deletions without the source database', {
  skip: !bin && !process.env.CI ? 'PostgreSQL temporário indisponível.' : false,
  timeout: 120_000,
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
    } finally {
      if (target) await target.close();
      if (source) await source.close();
      await admin.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
