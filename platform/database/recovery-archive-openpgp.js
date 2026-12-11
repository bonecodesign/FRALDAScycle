import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { chmod, link, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { spawn } from "node:child_process";
import { ASYMMETRIC_BACKUP_DESTINATION, ASYMMETRIC_BACKUP_FORMAT,
  ASYMMETRIC_BACKUP_PROJECT, ASYMMETRIC_BACKUP_PURPOSE,
  ASYMMETRIC_BACKUP_REPOSITORY } from "../packages/contracts/asymmetric-backup-manifest.js";
import { isMainModule } from "../packages/contracts/main-module.js";

const FINGERPRINT = /^[A-F0-9]{40}$/;
const HASH = /^[a-f0-9]{64}$/;
const MAX_PUBLIC_KEY_BYTES = 65_536;
const MAX_PROCESS_OUTPUT = 65_536;
const PROCESS_TIMEOUT_MS = 120_000;

function fail(code) { return new Error(`RECOVERY_OPENPGP_${code}`); }

async function privateRegularFile(path, minimum = 1) {
  let meta;
  try { meta = await lstat(path); } catch { throw fail("FILE_UNAVAILABLE"); }
  if (!meta.isFile() || meta.size < minimum || (meta.mode & 0o077) !== 0) {
    throw fail("PRIVATE_FILE_REQUIRED");
  }
  return meta;
}

async function sha256File(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function expectedChecksum(path) {
  await privateRegularFile(`${path}.sha256`);
  const value = (await readFile(`${path}.sha256`, "utf8")).trim();
  if (!HASH.test(value)) throw fail("SOURCE_CHECKSUM_INVALID");
  return value;
}

function runGpg(home, args, { stdin = null } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn("gpg", ["--no-options", "--homedir", home, "--batch", "--no-tty",
      "--no-auto-key-retrieve", ...args], { stdio: [stdin ? "pipe" : "ignore", "pipe", "pipe"] });
    const stdout = [], stderr = [];
    let stdoutBytes = 0, stderrBytes = 0, settled = false;
    let timer;
    const finish = error => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (error) rejectPromise(error);
      else resolvePromise(Buffer.concat(stdout));
    };
    const bounded = (target, kind) => chunk => {
      const bytes = kind === "stdout" ? (stdoutBytes += chunk.length) : (stderrBytes += chunk.length);
      if (bytes > MAX_PROCESS_OUTPUT) {
        child.kill("SIGKILL");
        finish(fail("PROCESS_OUTPUT_LIMIT"));
      } else target.push(chunk);
    };
    child.stdout.on("data", bounded(stdout, "stdout"));
    child.stderr.on("data", bounded(stderr, "stderr"));
    child.on("error", () => finish(fail("GPG_UNAVAILABLE")));
    child.on("close", code => finish(code === 0 ? null : fail("GPG_REJECTED")));
    timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(fail("GPG_TIMEOUT"));
    }, PROCESS_TIMEOUT_MS);
    timer.unref();
    if (stdin) child.stdin.end(stdin);
  });
}

async function stopAgent(home) {
  await new Promise(resolvePromise => {
    const child = spawn("gpgconf", ["--homedir", home, "--kill", "all"],
      { stdio: "ignore" });
    child.on("error", resolvePromise);
    child.on("close", resolvePromise);
  });
}

function fingerprints(bytes) {
  return bytes.toString("utf8").split("\n").filter(line => line.startsWith("fpr:"))
    .map(line => line.split(":")[9]).filter(Boolean);
}

function requireEnvironment(env) {
  if (env.NODE_ENV === "production" ||
      env.RECOVERY_OPENPGP_APPROVED !== "SYNTHETIC_OR_REVIEWED_CANDIDATE" ||
      env.GITHUB_REPOSITORY !== ASYMMETRIC_BACKUP_REPOSITORY ||
      !/^[a-f0-9]{40}$/.test(env.FRALDACYCLE_SOURCE_SHA ?? "") ||
      !/^[1-9][0-9]{0,19}$/.test(env.GITHUB_RUN_ID ?? "") ||
      !/^[1-9][0-9]?$|^100$/.test(env.GITHUB_RUN_ATTEMPT ?? "") ||
      !FINGERPRINT.test(env.RECOVERY_OPENPGP_RECIPIENT ?? "")) {
    throw fail("NOT_AUTHORIZED");
  }
}

export async function encryptBackupArchiveOpenPgp(env = process.env) {
  requireEnvironment(env);
  const input = resolve(env.DATABASE_DUMP_PATH ?? "");
  const destination = resolve(env.RECOVERY_OPENPGP_PATH ?? "");
  const publicKeyPath = resolve(env.RECOVERY_OPENPGP_PUBLIC_KEY_PATH ?? "");
  if (!input.endsWith(".dump") || !destination.endsWith(".dump.fcpgp") ||
      dirname(input) !== dirname(destination) || publicKeyPath === input ||
      publicKeyPath === destination) throw fail("PATH_INVALID");
  const inputMeta = await privateRegularFile(input);
  const publicKeyMeta = await lstat(publicKeyPath).catch(() => null);
  if (!publicKeyMeta?.isFile() || publicKeyMeta.size <= 0 ||
      publicKeyMeta.size > MAX_PUBLIC_KEY_BYTES) throw fail("PUBLIC_KEY_INVALID");
  const expected = await expectedChecksum(input);
  if (await sha256File(input) !== expected) throw fail("SOURCE_CHECKSUM_MISMATCH");
  const directory = await mkdtemp(`${dirname(destination)}/.${basename(destination)}.tmp-`);
  await chmod(directory, 0o700);
  const home = `${directory}/gnupg`;
  const intermediate = `${directory}/${basename(destination)}`;
  await mkdirPrivate(home);
  try {
    const publicKey = await readFile(publicKeyPath);
    await runGpg(home, ["--import"], { stdin: publicKey });
    const listed = fingerprints(await runGpg(home, ["--with-colons", "--list-keys"]));
    const secret = fingerprints(await runGpg(home, ["--with-colons", "--list-secret-keys"]));
    if (!listed.includes(env.RECOVERY_OPENPGP_RECIPIENT) || secret.length) {
      throw fail("RECIPIENT_REJECTED");
    }
    await runGpg(home, ["--trust-model", "always", "--recipient",
      `${env.RECOVERY_OPENPGP_RECIPIENT}!`, "--cipher-algo", "AES256", "--force-mdc",
      "--compress-algo", "none", "--output", intermediate, "--encrypt", input]);
    const outputMeta = await privateRegularFile(intermediate);
    if (inputMeta.size !== (await lstat(input)).size || await sha256File(input) !== expected) {
      throw fail("SOURCE_CHANGED");
    }
    const ciphertextSha256 = await sha256File(intermediate);
    await writeFile(`${intermediate}.sha256`, `${ciphertextSha256}\n`, { flag: "wx", mode: 0o600 });
    await link(intermediate, destination);
    try { await link(`${intermediate}.sha256`, `${destination}.sha256`); }
    catch (error) { await rm(destination, { force: true }); throw error; }
    return Object.freeze({
      format: ASYMMETRIC_BACKUP_FORMAT,
      purpose: ASYMMETRIC_BACKUP_PURPOSE,
      repository: ASYMMETRIC_BACKUP_REPOSITORY,
      sourceSha: env.FRALDACYCLE_SOURCE_SHA,
      runId: env.GITHUB_RUN_ID,
      runAttempt: Number(env.GITHUB_RUN_ATTEMPT),
      projectRef: ASYMMETRIC_BACKUP_PROJECT,
      recipientFingerprint: env.RECOVERY_OPENPGP_RECIPIENT,
      destination: ASYMMETRIC_BACKUP_DESTINATION,
      createdAt: new Date(Math.floor(Date.now() / 1000) * 1000).toISOString(),
      archiveName: basename(destination),
      plaintextSha256: expected,
      plaintextBytes: inputMeta.size,
      ciphertextSha256,
      ciphertextBytes: outputMeta.size,
    });
  } finally {
    await stopAgent(home);
    await rm(directory, { recursive: true, force: true });
  }
}

async function mkdirPrivate(path) {
  await mkdir(path, { mode: 0o700 });
}

if (isMainModule(import.meta.url)) {
  encryptBackupArchiveOpenPgp().then(result => console.log(JSON.stringify(result)))
    .catch(() => { console.error("RECOVERY_OPENPGP_OPERATION_FAILED"); process.exitCode = 1; });
}
