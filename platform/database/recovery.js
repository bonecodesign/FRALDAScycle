import { spawn } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { isMainModule } from "../packages/contracts/main-module.js";
import { chmod, link, lstat, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

const PG_TLS_ENVIRONMENT = new Set([
  "PGSSLROOTCERT", "PGSSLCERT", "PGSSLKEY", "PGSSLCRL", "PGSSLCRLDIR",
  "PGSSLMINPROTOCOLVERSION", "PGSSLMAXPROTOCOLVERSION",
]);
const VALID_SSL_MODES = new Set(["disable", "allow", "prefer", "require", "verify-ca", "verify-full"]);

function dumpPath(value) {
  if (!value) throw new Error("DATABASE_DUMP_PATH is required");
  const path = resolve(value);
  if (!path.endsWith(".dump")) throw new Error("DATABASE_DUMP_PATH must end with .dump");
  return path;
}

function databaseEnvironment(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Database URL is invalid"); }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") throw new Error("Database URL must use PostgreSQL");
  if (!url.hostname || !url.pathname || url.pathname === "/") {
    throw new Error("Database URL must include host and database name");
  }
  if (url.hash) throw new Error("Database URL fragments are not supported");
  const queryKeys = [...url.searchParams.keys()];
  if (queryKeys.some(key => key !== "sslmode")) throw new Error("Database URL contains an unsupported parameter");
  if (queryKeys.filter(key => key === "sslmode").length > 1) throw new Error("Database URL must contain at most one sslmode");
  const sslmode = url.searchParams.get("sslmode");
  if (queryKeys.length && !VALID_SSL_MODES.has(sslmode)) {
    throw new Error("Database URL sslmode is invalid");
  }
  let username, password, database;
  try {
    username = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    database = decodeURIComponent(url.pathname.slice(1));
  } catch { throw new Error("Database URL contains invalid percent encoding"); }
  if (!username) throw new Error("Database URL must include username");
  if (!database) throw new Error("Database URL must include host and database name");
  // pg_restore --dbname accepts a libpq connection string, not just a name.
  // Do not let a decoded URL path override the validated host, database or TLS.
  if (database.includes("=") || /^postgres(?:ql)?:\/\//i.test(database) || /[\x00-\x1f\x7f]/.test(database)) {
    throw new Error("Database URL must contain a literal database name, not connection parameters");
  }
  const port = Number(url.port || "5432");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Database URL port is invalid");
  }
  return {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ""),
    PGPORT: String(port),
    PGUSER: username,
    PGPASSWORD: password,
    PGDATABASE: database,
    ...(sslmode ? { PGSSLMODE: sslmode } : {}),
  };
}

// libpq defaults to sslmode=prefer. A remote dump or restore must not silently
// fall back to plaintext, skip CA validation, or ignore the server hostname.
function verifiedRecoveryEnvironment(value) {
  const environment = databaseEnvironment(value);
  const hostname = environment.PGHOST.toLowerCase().replace(/\.$/, "");
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  if (!loopback && environment.PGSSLMODE !== "verify-full") {
    throw new Error("Remote backup/restore requires sslmode=verify-full for certificate and hostname verification");
  }
  return environment;
}

function databaseIdentity(value) {
  const environment = databaseEnvironment(value);
  const hostname = environment.PGHOST.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  const canonicalHost = ['localhost', '127.0.0.1', '::1'].includes(hostname) ? 'loopback' : hostname;
  return `${canonicalHost}:${environment.PGPORT}/${environment.PGDATABASE}`;
}

async function sha256File(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

export function createBackupPlan(env = process.env) {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  return Object.freeze({
    command: "pg_dump",
    args: ["--format=custom", "--compress=9", "--no-owner", "--no-privileges", "--file", dumpPath(env.DATABASE_DUMP_PATH)],
    env: verifiedRecoveryEnvironment(env.DATABASE_URL),
  });
}

export function createRestorePlan(env = process.env) {
  if (env.CONFIRM_DATABASE_RESTORE !== "RESTORE") throw new Error("Set CONFIRM_DATABASE_RESTORE=RESTORE to authorize restoration");
  if (!env.RESTORE_DATABASE_URL) throw new Error("RESTORE_DATABASE_URL is required");
  if (env.DATABASE_URL && databaseIdentity(env.DATABASE_URL) === databaseIdentity(env.RESTORE_DATABASE_URL)) {
    throw new Error("RESTORE_DATABASE_URL must target a database different from DATABASE_URL");
  }
  // A generic RESTORE acknowledgement is insufficient for a remote destination.
  // Require its exact, secret-free host:port/database identity to avoid accidentally
  // running pg_restore --clean against another hosted PostgreSQL environment.
  const restoreEnvironment = verifiedRecoveryEnvironment(env.RESTORE_DATABASE_URL);
  const hostname = restoreEnvironment.PGHOST.toLowerCase().replace(/\.$/, "");
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  if (!loopback && env.CONFIRM_REMOTE_RESTORE_TARGET !== databaseIdentity(env.RESTORE_DATABASE_URL)) {
    throw new Error("Remote restoration requires CONFIRM_REMOTE_RESTORE_TARGET matching the exact host:port/database");
  }
  return Object.freeze({
    command: "pg_restore",
    args: ["--clean", "--if-exists", "--exit-on-error", "--single-transaction", "--no-owner", "--no-privileges", "--dbname", databaseEnvironment(env.RESTORE_DATABASE_URL).PGDATABASE, dumpPath(env.DATABASE_DUMP_PATH)],
    env: restoreEnvironment,
  });
}

export function executePlan(plan, { spawnImpl = spawn, parentEnv = process.env, timeoutMs = 120_000, quiet = false } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error("PostgreSQL command timeout must be a positive integer");
  }
  const inheritedEnv = Object.fromEntries(Object.entries(parentEnv)
    .filter(([name]) => name !== "DATABASE_URL" && name !== "RESTORE_DATABASE_URL")
    .filter(([name]) => !/^PG/i.test(name) || PG_TLS_ENVIRONMENT.has(name)));
  return new Promise((resolvePromise, reject) => {
    let child;
    try {
      child = spawnImpl(plan.command, plan.args, {
        stdio: quiet ? "ignore" : "inherit",
        env: { ...inheritedEnv, ...plan.env },
        shell: false,
        umask: 0o077,
      });
    } catch {
      reject(new Error(`${plan.command} is unavailable`));
      return;
    }
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolvePromise();
    };
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* A failed kill must not report success. */ }
      finish(new Error(`${plan.command} timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    child.once("error", () => finish(new Error(`${plan.command} is unavailable`)));
    child.once("exit", (code) => code === 0
      ? finish()
      : finish(new Error(`${plan.command} failed with exit code ${code}`)));
  });
}

export async function executeBackupPlan(plan, options = {}) {
  if (plan?.command !== "pg_dump") throw new Error("A pg_dump plan is required");
  const fileIndex = plan.args.indexOf("--file");
  if (fileIndex < 0) throw new Error("Backup plan must define an output file");
  const destination = plan.args[fileIndex + 1];
  if (!destination) throw new Error("Backup plan must define an output file");

  const privateDirectory = await mkdtemp(join(dirname(destination), `.${basename(destination)}.tmp-`));
  try {
    await chmod(privateDirectory, 0o700);
    const temporaryDump = join(privateDirectory, basename(destination));
    // pg_dump preserves the mode of an existing output file. Pre-creating it
    // exclusively avoids relying on the parent process umask, which spawn()
    // does not configure portably.
    await writeFile(temporaryDump, "", { mode: 0o600, flag: "wx" });
    const args = [...plan.args];
    args[fileIndex + 1] = temporaryDump;
    await executePlan({ ...plan, args }, options);

    const output = await stat(temporaryDump);
    if (!output.isFile() || output.size === 0 || (output.mode & 0o077) !== 0) {
      throw new Error("Backup output must be a non-empty private file");
    }
    const digest = await sha256File(temporaryDump);
    const temporaryChecksum = `${temporaryDump}.sha256`;
    await writeFile(temporaryChecksum, `${digest}\n`, { mode: 0o600, flag: "wx" });
    // link() publishes atomically and fails if the destination already exists.
    await link(temporaryDump, destination);
    try {
      await link(temporaryChecksum, `${destination}.sha256`);
    } catch (error) {
      // The dump was created by this execution and is unusable without its checksum.
      await rm(destination, { force: true });
      throw error;
    }
  } finally {
    await rm(privateDirectory, { recursive: true, force: true });
  }
}

export async function executeRestorePlan(plan, options = {}) {
  if (plan?.command !== "pg_restore") throw new Error("A pg_restore plan is required");
  const dumpFile = plan.args.at(-1);
  if (typeof dumpFile !== "string" || !dumpFile.endsWith(".dump")) {
    throw new Error("Restore plan must define a dump file");
  }
  let dump;
  try { dump = await lstat(dumpFile); }
  catch { throw new Error("Restore dump is unavailable"); }
  if (!dump.isFile() || dump.size === 0 || (dump.mode & 0o077) !== 0) {
    throw new Error("Restore dump must be a non-empty private regular file");
  }
  const checksumFile = `${dumpFile}.sha256`;
  let checksumMetadata, expected;
  try { [checksumMetadata, expected] = await Promise.all([lstat(checksumFile), readFile(checksumFile, "utf8")]); }
  catch { throw new Error("Restore checksum is unavailable"); }
  if (!checksumMetadata.isFile() || (checksumMetadata.mode & 0o077) !== 0 || !/^[a-f0-9]{64}\n?$/.test(expected)) {
    throw new Error("Restore checksum must be a private SHA-256 file");
  }
  const actual = await sha256File(dumpFile);
  const normalized = expected.trim();
  if (!timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(normalized, "hex"))) {
    throw new Error("Restore dump checksum mismatch");
  }
  await executePlan(plan, options);
  // A raw restore is never a release decision. Bind the privacy fallback to
  // the digest actually checked by this operation, not a caller's assertion.
  if (await sha256File(dumpFile) !== actual) throw new Error("Restore dump changed during execution");
  return Object.freeze({ backupSha256: actual, releaseAllowed: false });
}

const mode = process.argv[2];
if (isMainModule(import.meta.url)) {
  async function main() {
    if (mode === "backup") return executeBackupPlan(createBackupPlan());
    if (mode === "restore") {
      // The public CLI can no longer perform a raw restore without the
      // founder-approved family-profile quarantine. Library-only restore
      // remains for explicitly isolated synthetic tests.
      const { restoreGuardedWorkingCopy } = await import("./guarded-recovery.js");
      const result = await restoreGuardedWorkingCopy(process.env);
      console.log(JSON.stringify(result));
      return;
    }
    console.error("Usage: node database/recovery.js <backup|restore>");
    process.exitCode = 2;
  }
  main().catch(() => {
    // A PostgreSQL or migration error can contain private row data.
    console.error("Recovery failed; target must remain isolated. No release authorized.");
    process.exitCode = 1;
  });
}
