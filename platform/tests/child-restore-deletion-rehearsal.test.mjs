import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, chmod, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDatabase } from '../database/client.js';
import { createBackupPlan, createRestorePlan, executeBackupPlan, executeRestorePlan } from '../database/recovery.js';
import { nativePostgresTools, withNativeTestPostgres, spawnPostgresTestTool } from '../tools/native-postgres.mjs';

const bin = await nativePostgresTools();
test('isolated restore rehearsal detects and reapplies a synthetic deletion after backup', {
  skip: !bin && !process.env.CI ? 'PostgreSQL temporário indisponível.' : false,
  timeout: 120_000,
}, async () => {
  await withNativeTestPostgres(async databaseUrl => {
    const sourceUrl = new URL(databaseUrl);
    assert.equal(sourceUrl.hostname, '127.0.0.1');
    assert.equal(sourceUrl.pathname, '/postgres');
    const targetUrl = new URL(sourceUrl);
    targetUrl.pathname = '/child_restore_fixture';
    const directory = await mkdtemp(join(tmpdir(), 'fc-child-restore-fixture-'));
    await chmod(directory, 0o700);
    const dump = join(directory, 'fixture.dump');
    const source = createDatabase({ databaseUrl: sourceUrl.toString(), databaseSsl: false });
    let target;
    const spawnImpl = (command, args, options) => spawnPostgresTestTool(bin, command, args, options);
    const env = {
      DATABASE_URL: sourceUrl.toString(),
      RESTORE_DATABASE_URL: targetUrl.toString(),
      DATABASE_DUMP_PATH: dump,
      CONFIRM_DATABASE_RESTORE: 'RESTORE',
    };
    try {
      // Synthetic table only. No hosted connection and no real child data.
      await source.query(`CREATE TABLE child_restore_fixture (
        profile_id integer PRIMARY KEY, birth_date date, emoji text,
        deleted_at timestamptz, personalization_enabled boolean NOT NULL
      )`);
      await source.query(`INSERT INTO child_restore_fixture VALUES
        (1, '2024-01-01', 'star', NULL, true),
        (2, '2024-02-01', 'moon', NULL, true)`);
      await executeBackupPlan(createBackupPlan(env), { spawnImpl });

      // Fixture journal is deliberately held outside the dump; it is not a
      // durable or authenticated production deletion ledger.
      const independentFixtureJournal = [{ profileId: 1 }];
      await source.query(`UPDATE child_restore_fixture
        SET birth_date=NULL, emoji=NULL, deleted_at=now(), personalization_enabled=false
        WHERE profile_id=1`);
      await source.query('CREATE DATABASE child_restore_fixture');
      target = createDatabase({ databaseUrl: targetUrl.toString(), databaseSsl: false });
      await executeRestorePlan(createRestorePlan(env), { spawnImpl });

      let restored = (await target.query(
        'SELECT profile_id, birth_date, emoji, deleted_at, personalization_enabled FROM child_restore_fixture ORDER BY profile_id'
      )).rows;
      assert.ok(restored[0].birth_date, 'old backup recreates the active synthetic profile');
      assert.equal(restored[0].personalization_enabled, true);

      // Local-only demonstration, not production replay or evidence of
      // journal completeness. Repeat to check idempotence.
      for (let pass=0; pass<2; pass++) {
        for (const event of independentFixtureJournal) {
          const result = await target.query(`UPDATE child_restore_fixture
            SET birth_date=NULL, emoji=NULL, deleted_at=COALESCE(deleted_at,now()),
                personalization_enabled=false WHERE profile_id=$1`, [event.profileId]);
          assert.equal(result.rowCount, 1);
        }
      }
      restored = (await target.query(
        'SELECT profile_id, birth_date, emoji, deleted_at, personalization_enabled FROM child_restore_fixture ORDER BY profile_id'
      )).rows;
      assert.equal(restored[0].birth_date, null);
      assert.equal(restored[0].emoji, null);
      assert.ok(restored[0].deleted_at);
      assert.equal(restored[0].personalization_enabled, false);
      assert.ok(restored[1].birth_date);
      assert.equal(restored[1].personalization_enabled, true);
    } finally {
      if (target) await target.close();
      await source.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});
