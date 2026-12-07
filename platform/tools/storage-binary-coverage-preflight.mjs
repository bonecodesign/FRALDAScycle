import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isMainModule } from "../packages/contracts/main-module.js";
import { createBackupPlan } from "../database/recovery.js";
import { validateBackupProtectionFiles } from "./dropbox-encrypted-upload.mjs";

// The PostgreSQL dump contains the storage metadata tables, NOT the underlying
// uploaded file bytes. Never declare a database-only archive complete while
// buckets or object rows exist. A future blob-backup implementation is required.
export const STORAGE_INVENTORY_QUERY =
  "SELECT CASE WHEN EXISTS (SELECT 1 FROM storage.buckets) " +
  "OR EXISTS (SELECT 1 FROM storage.objects) " +
  "THEN 'STORAGE_EXTERNAL_COPY_REQUIRED' ELSE 'STORAGE_EMPTY_DB_ONLY' END;";

const execFileAsync = promisify(execFile);
function fail(reason) { return new Error(`STORAGE_COVERAGE_${reason}`); }


// Report fixed categories only; never include child-process error messages,
// command arguments, environment, stdout or stderr in diagnostics.
export function classifyStorageExecutionFailure(error) {
  if (error?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") return "OUTPUT_LIMIT";
  if (error?.code === "ENOENT" || error?.code === "EACCES") return "CLIENT_UNAVAILABLE";
  if (error?.killed || error?.signal === "SIGTERM" || error?.signal === "SIGKILL") return "CLIENT_INTERRUPTED";
  if ([125,126,127].includes(error?.code)) return "CONTAINER_EXECUTION";
  const stderr = typeof error?.stderr === "string" ? error.stderr : "";
  if (/password authentication failed|authentication failed/i.test(stderr)) return "AUTHENTICATION";
  if (/certificate verify failed|certificate verification failed|root certificate|certificate.*does not match/i.test(stderr)) return "TLS_VALIDATION";
  if (/permission denied for (schema|table|relation)/i.test(stderr)) return "SQL_PERMISSION";
  if (/connection refused|connection timed out|could not translate host name|network is unreachable|remaining connection slots|too many connections/i.test(stderr)) return "CONNECTION";
  return "DATABASE_INVENTORY_UNAVAILABLE";
}
const SAFE_FAILURES = new Set([
  "OUTPUT_LIMIT","CLIENT_UNAVAILABLE","CLIENT_INTERRUPTED","CONTAINER_EXECUTION",
  "AUTHENTICATION","TLS_VALIDATION","SQL_PERMISSION","CONNECTION",
  "DATABASE_INVENTORY_UNAVAILABLE","UNTRUSTED_RESPONSE",
  "EXTERNAL_FILES_NOT_BACKED_UP","WORKDIR_UNAVAILABLE"
].map(reason => "STORAGE_COVERAGE_" + reason));
export function storageFailureCode(error) {
  return SAFE_FAILURES.has(error?.message) ? error.message : "STORAGE_COVERAGE_PREFLIGHT_FAILED";
}

export function inspectStorageInventoryOutput(stdout) {
  if (typeof stdout !== "string" || stdout.length > 128) throw fail("UNTRUSTED_RESPONSE");
  const status = stdout.trim();
  if (status === "STORAGE_EXTERNAL_COPY_REQUIRED") throw fail("EXTERNAL_FILES_NOT_BACKED_UP");
  if (status !== "STORAGE_EMPTY_DB_ONLY") throw fail("UNTRUSTED_RESPONSE");
  return Object.freeze({
    status: "STORAGE_EMPTY_DB_ONLY",
    bucketAndObjectRowsConfirmedAbsent: true,
    databaseBackupExecuted: false,
    storageBinaryBackupValidated: false,
  });
}

export async function verifyNoUnprotectedStorageBinaries(env = process.env, {
  execute = execFileAsync,
} = {}) {
  // Same strict project/credential/CA checks as the private uploader, before
  // connecting to the hosted database. No secrets appear in command arguments.
  await validateBackupProtectionFiles(env);
  const plan = createBackupPlan(env);
  if (typeof env.FC_BACKUP_WORKDIR !== "string" ||
      !env.FC_BACKUP_WORKDIR.trim()) throw fail("WORKDIR_UNAVAILABLE");
  const commandEnvironment = {
    PATH: env.PATH || process.env.PATH,
    HOME: env.HOME || process.env.HOME,
    FC_BACKUP_WORKDIR: env.FC_BACKUP_WORKDIR,
    PGSSLROOTCERT: env.PGSSLROOTCERT,
    ...plan.env,
  };
  const args = [
    "--no-psqlrc", "--no-align", "--tuples-only", "--quiet", "--no-password",
    "--set", "ON_ERROR_STOP=1", "--command", STORAGE_INVENTORY_QUERY,
  ];
  let result;
  try {
    result = await execute("psql", args, {
      env: commandEnvironment, encoding: "utf8", timeout: 30_000,
      // Cold container pulls may emit progress on stderr; stdout still has the strict 128-byte check.
      maxBuffer: 64 * 1024, windowsHide: true,
    });
  } catch (error) {
    // Neither stderr nor underlying execution errors may be shown: libpq can
    // include hostname/user/connection details in errors and Github logs.
    throw fail(classifyStorageExecutionFailure(error));
  }
  return inspectStorageInventoryOutput(result?.stdout);
}

if (isMainModule(import.meta.url)) {
  verifyNoUnprotectedStorageBinaries().then(report => {
    console.log(JSON.stringify(report));
  }).catch(error => {
    console.error(storageFailureCode(error));
    process.exitCode = 1;
  });
}
