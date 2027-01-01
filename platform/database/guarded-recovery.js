import { createDatabase } from "./client.js";
import { migrate } from "./migrate.js";
import { createRestorePlan, executeRestorePlan } from "./recovery.js";
import { quarantineUnprovenChildRestore } from "./child-deletion-restore.js";

// Only local, newly provisioned working copies. No hosted restoration or
// promotion can be authorized by this command, regardless of environment flags.
export function createGuardedRestorePlan(env = process.env) {
  if (env.NODE_ENV === "production" || !env.DATABASE_URL ||
      env.CONFIRM_UNPROVEN_CHILD_RESTORE !== "QUARANTINE_UNPROVEN_RESTORE") {
    throw new Error("GUARDED_RESTORE_CONFIRMATION_REQUIRED");
  }
  const plan = createRestorePlan(env);
  const url = new URL(env.RESTORE_DATABASE_URL);
  if (url.hostname !== "127.0.0.1" || url.search || url.hash ||
      !/^fc_child_restore_[a-z0-9_]{1,40}$/.test(plan.env.PGDATABASE) ||
      env.CONFIRM_GUARDED_RESTORE_TARGET !== `127.0.0.1:${plan.env.PGPORT}/${plan.env.PGDATABASE}`) {
    throw new Error("GUARDED_RESTORE_TARGET_INVALID");
  }
  return Object.freeze({
    ...plan,
    env: Object.freeze({ ...plan.env, PGSSLMODE: "disable" }),
  });
}

async function checkTarget(database, targetName, requireEmpty) {
  const result = await database.query(`
    SELECT current_database() AS name,
      (SELECT count(*)::int FROM pg_stat_activity
        WHERE datname=current_database() AND pid<>pg_backend_pid()) AS other_sessions,
      (SELECT count(*)::int FROM pg_namespace
        WHERE nspname NOT IN ('pg_catalog','information_schema','public')
          AND nspname NOT LIKE 'pg_%') AS other_schemas,
      (SELECT count(*)::int FROM pg_class WHERE relnamespace='public'::regnamespace) AS public_relations,
      (SELECT count(*)::int FROM pg_proc WHERE pronamespace='public'::regnamespace) AS public_routines,
      (SELECT count(*)::int FROM pg_type WHERE typnamespace='public'::regnamespace) AS public_types
  `);
  const row = result.rows[0];
  if (!row || row.name !== targetName || row.other_sessions !== 0 ||
      (requireEmpty && (row.other_schemas !== 0 || row.public_relations !== 0 ||
        row.public_routines !== 0 || row.public_types !== 0))) {
    throw new Error("GUARDED_RESTORE_TARGET_NOT_FRESH_OR_OFFLINE");
  }
}

export async function restoreGuardedWorkingCopy(env = process.env, { spawnImpl } = {}) {
  const plan = createGuardedRestorePlan(env);
  const targetName = plan.env.PGDATABASE;
  // Do not load global application config or use the source URL to connect.
  const database = createDatabase({ databaseUrl: env.RESTORE_DATABASE_URL, databaseSsl: false });
  try {
    await checkTarget(database, targetName, true);
    const parentEnv = Object.fromEntries(["PATH","LANG","LC_ALL","TMPDIR"].filter(name =>
      typeof env[name] === "string").map(name => [name, env[name]]));
    const restored = await executeRestorePlan(plan, { ...(spawnImpl ? { spawnImpl } : {}), parentEnv, quiet: true });
    await checkTarget(database, targetName, false);
    await migrate(database);
    const result = await quarantineUnprovenChildRestore(database, {
      backupSha256: restored.backupSha256,
      expectedQuarantinedDatabase: targetName,
      confirmQuarantine: "QUARANTINE_UNPROVEN_RESTORE",
    });
    if (result.alreadyApplied || result.releaseAllowed !== false || result.newConsentRequired !== true) {
      throw new Error("GUARDED_RESTORE_QUARANTINE_INVALID");
    }
    await checkTarget(database, targetName, false);
    return Object.freeze({
      workingCopyPrepared: true,
      oldProfilesQuarantined: result.quarantined,
      newConsentRequired: true,
      releaseAllowed: false,
    });
  } finally {
    await database.close();
  }
}
