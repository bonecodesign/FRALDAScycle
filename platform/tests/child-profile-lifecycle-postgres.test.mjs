import assert from "node:assert/strict";
import test from "node:test";
import { createChildProfileLifecycleRepository } from "../database/child-profile-lifecycle-repository.js";
import { createChildProfileRepository } from "../database/child-profile-repository.js";
import { createNotificationRepository } from "../database/notification-repository.js";
import { createDatabase } from "../database/client.js";
import { discoverMigrations, migrate } from "../database/migrate.js";
import { nativePostgresTools, withNativeTestPostgres } from "../tools/native-postgres.mjs";
import { runNotificationBatch } from "../workers/notifications.js";

const native = await nativePostgresTools();

test("age limit warning and closure are atomic, private and idempotent in PostgreSQL", {
  skip: !native && !process.env.CI ? "PostgreSQL nativo ausente neste ambiente." : false,
  timeout: 60_000,
}, async () => {
  await withNativeTestPostgres(async databaseUrl => {
    const database = createDatabase({ databaseUrl, databaseSsl: false });
    try {
      await migrate(database, await discoverMigrations());
      const account = "11111111-1111-4111-8111-111111111111";
      await database.query(
        `INSERT INTO users(id,email,email_verified_at,password_hash,display_name,role,adult_declaration_version,adult_declared_at)
         VALUES($1,'family-lifecycle@example.test',now(),'fixture','Responsável fictício','customer','FC-AGE-1',now())`,
        [account],
      );
      await database.query(
        `INSERT INTO child_profiles(account_id,birth_date,emoji,consent_version,consented_at,personalization_enabled)
         VALUES($1,'2013-11-22','🍼','FC-CHILD-PROFILE-1',now(),true),
               ($1,'2013-10-23','🧸','FC-CHILD-PROFILE-1',now(),true),
               ($1,'2020-01-01','⭐','FC-CHILD-PROFILE-1',now(),true)`,
        [account],
      );
      const repository = createChildProfileLifecycleRepository(database);
      assert.deepEqual(await repository.process(new Date("2026-10-23T12:00:00Z")), { warnings: 1, closed: 1 });
      assert.deepEqual(await repository.process(new Date("2026-10-23T18:00:00Z")), { warnings: 0, closed: 0 });

      const ageOnlyAccount = "55555555-5555-4555-8555-555555555555";
      await database.query(
        `INSERT INTO users(id,email,password_hash,display_name,role,adult_declaration_version,adult_declared_at)
         VALUES($1,'family-age-only@example.test','fixture','Responsável etário','customer','FC-AGE-1',now())`,
        [ageOnlyAccount],
      );
      await database.query(
        `INSERT INTO child_profiles(account_id,birth_date,emoji,consent_version,consented_at,personalization_enabled)
         VALUES($1,'2013-10-23','🌙','FC-CHILD-PROFILE-1',now(),true)`,
        [ageOnlyAccount],
      );
      assert.deepEqual(await repository.process(new Date("2026-10-23T19:00:00Z")), { warnings: 0, closed: 1 });
      assert.equal(await createChildProfileRepository(database).operationProfileState(ageOnlyAccount), "age_limit_ended");

      const profiles = (await database.query(`SELECT id,birth_date,emoji,deleted_at,lifecycle_ended_reason FROM child_profiles ORDER BY emoji`)).rows;
      const tombstones = (await database.query('SELECT profile_id FROM fc_child_privacy.deletion_outbox')).rows;
      assert.deepEqual(tombstones.map(row=>row.profile_id).sort(),profiles.filter(row=>row.lifecycle_ended_reason==='age_limit').map(row=>row.id).sort());
      // Physical deletion also captures a tombstone; a repeated hard deletion
      // of a closed row does not duplicate its event.
      const hardDeleted=profiles.find(row=>row.emoji==='⭐');
      await database.query('DELETE FROM child_profiles WHERE id=$1',[hardDeleted.id]);
      const previousClosed=profiles.find(row=>row.lifecycle_ended_reason==='age_limit');
      await database.query('DELETE FROM child_profiles WHERE id=$1',[previousClosed.id]);
      const afterHardDelete=(await database.query('SELECT profile_id FROM fc_child_privacy.deletion_outbox')).rows;
      assert.deepEqual(afterHardDelete.map(row=>row.profile_id).sort(),[...tombstones.map(row=>row.profile_id),hardDeleted.id].sort());
      // An unprivileged database role cannot read or alter the internal outbox.
      await database.query('CREATE ROLE fc_fixture_unprivileged NOLOGIN');
      const access=(await database.query("SELECT has_schema_privilege('fc_fixture_unprivileged','fc_child_privacy','USAGE') AS schema_access, has_table_privilege('fc_fixture_unprivileged','fc_child_privacy.deletion_outbox','SELECT,INSERT,UPDATE,DELETE') AS table_access")).rows[0];
      assert.deepEqual(access,{schema_access:false,table_access:false});
      const ended = profiles.find(row => row.lifecycle_ended_reason === "age_limit");
      assert.equal(ended.birth_date, null);
      assert.equal(ended.emoji, null);
      assert.ok(ended.deleted_at);
      assert.equal((await database.query(`SELECT count(*)::int AS count FROM account_notices WHERE user_id=$1 AND kind='child_profile_age_limit'`, [account])).rows[0].count, 2);
      const jobs = (await database.query(`SELECT payload::text AS payload FROM notification_outbox WHERE recipient_user_id=$1 AND kind='account_lifecycle_notice'`, [account])).rows;
      assert.equal(jobs.length, 2);
      assert.ok(jobs.every(row => !/2013|birth/i.test(row.payload)));
      for (const job of jobs) {
        const payload = JSON.parse(job.payload);
        assert.deepEqual(Object.keys(payload).sort(), ["channel","event"],
          "new age notifications must store no emoji, birth date or profile identifier");
        assert.equal(payload.channel, "email");
        assert.ok(["child_profile_age_limit_warning","child_profile_age_limit_closed"].includes(payload.event));
      }
      // Simulate a legacy queued notification written by an older release:
      // its historical payload may contain child details. The final dispatcher
      // must not send them to the external provider.
      await database.query(`UPDATE notification_outbox
        SET payload=payload || '{"emoji":"🍼","birthDate":"2013-10-23","childProfileId":"synthetic-profile"}'::jsonb
        WHERE recipient_user_id=$1 AND kind='account_lifecycle_notice'`,[account]);
      const deliveries = [];
      assert.equal(await runNotificationBatch(
        createNotificationRepository(database),
        { notificationWebhookUrl: "https://synthetic.example.test", notificationWebhookSecret: "synthetic" },
        async (_url, options) => { deliveries.push(JSON.parse(options.body)); return { ok: true, status: 200 }; },
      ), 3);
      assert.equal(deliveries.length, 2);
      assert.ok(deliveries.every(delivery => delivery.kind === "account_lifecycle_notice"));
      assert.deepEqual(new Set(deliveries.map(delivery => delivery.payload.event)),
        new Set(["child_profile_age_limit_warning","child_profile_age_limit_closed"]));
      for (const delivery of deliveries) {
        assert.deepEqual(Object.keys(delivery.payload).sort(), ["channel","event"]);
        assert.equal(delivery.payload.channel, "email");
        assert.doesNotMatch(JSON.stringify(delivery), /emoji|birthDate|childProfileId|2013-10-23|🍼/i);
      }
      const audit = (await database.query(`SELECT metadata::text AS metadata FROM audit_events WHERE actor_user_id=$1 AND action='child_profile.age_limit_closed'`, [account])).rows;
      assert.equal(audit.length, 1);
      assert.doesNotMatch(audit[0].metadata, /2013|birth/i);
    } finally { await database.close(); }
  });
});
