import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encryptBackupArchiveOpenPgp } from "../database/recovery-archive-openpgp.js";
import { canonicalAsymmetricBackupManifest } from "../packages/contracts/asymmetric-backup-manifest.js";

const sha = value => createHash("sha256").update(value).digest("hex");

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "fc466-"));
  await chmod(root, 0o700);
  const owner = join(root, "owner");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(owner, { mode: 0o700 }));
  execFileSync("gpg", ["--no-options", "--homedir", owner, "--batch", "--no-tty",
    "--pinentry-mode", "loopback", "--passphrase", "", "--quick-generate-key",
    "FC466 synthetic <fc466@example.invalid>", "rsa2048", "encr", "1d"], { stdio: "ignore" });
  const listing = execFileSync("gpg", ["--no-options", "--homedir", owner,
    "--batch", "--with-colons", "--list-keys"], { encoding: "utf8" });
  const fingerprint = listing.split("\n").find(line => line.startsWith("fpr:")).split(":")[9];
  const publicKey = execFileSync("gpg", ["--no-options", "--homedir", owner,
    "--batch", "--export", fingerprint]);
  const dump = Buffer.concat([Buffer.from("FC466 SYNTHETIC ONLY\0"), Buffer.alloc(64 * 1024, 0x46)]);
  const input = join(root, "fc-br-synthetic.dump");
  const destination = `${input}.fcpgp`;
  const publicKeyPath = join(root, "recipient.gpg");
  await writeFile(input, dump, { mode: 0o600 });
  await writeFile(`${input}.sha256`, `${sha(dump)}\n`, { mode: 0o600 });
  await writeFile(publicKeyPath, publicKey, { mode: 0o600 });
  const env = {
    NODE_ENV: "test",
    RECOVERY_OPENPGP_APPROVED: "SYNTHETIC_OR_REVIEWED_CANDIDATE",
    GITHUB_REPOSITORY: "bonecodesign/fraldacycle-backups-private",
    FRALDACYCLE_SOURCE_SHA: "a".repeat(40),
    GITHUB_RUN_ID: "46950113753",
    GITHUB_RUN_ATTEMPT: "1",
    RECOVERY_OPENPGP_RECIPIENT: fingerprint,
    DATABASE_DUMP_PATH: input,
    RECOVERY_OPENPGP_PATH: destination,
    RECOVERY_OPENPGP_PUBLIC_KEY_PATH: publicKeyPath,
  };
  return { root, owner, dump, destination, publicKeyPath, fingerprint, env };
}

async function cleanup(value) {
  try { execFileSync("gpgconf", ["--homedir", value.owner, "--kill", "all"], { stdio: "ignore" }); }
  finally { await rm(value.root, { recursive: true, force: true }); }
}

test("streams a private dump to an OpenPGP recipient without importing a private key", async () => {
  const value = await fixture();
  try {
    const result = await encryptBackupArchiveOpenPgp(value.env);
    assert.equal(result.format, "fraldacycle.backup.openpgp.v1");
    assert.equal(result.recipientFingerprint, value.fingerprint);
    assert.equal(result.plaintextSha256, sha(value.dump));
    assert.equal(result.ciphertextSha256, (await readFile(`${value.destination}.sha256`, "utf8")).trim());
    assert.ok(canonicalAsymmetricBackupManifest(result).length > 0);
    const recovered = execFileSync("gpg", ["--no-options", "--homedir", value.owner,
      "--batch", "--no-tty", "--decrypt", value.destination], { stdio: ["ignore", "pipe", "ignore"] });
    assert.deepEqual(recovered, value.dump);
  } finally { await cleanup(value); }
});

test("fails closed for wrong recipient, source checksum, production and overwrite", async () => {
  for (const delta of [
    { RECOVERY_OPENPGP_RECIPIENT: "0".repeat(40) },
    { NODE_ENV: "production" },
  ]) {
    const value = await fixture();
    try { await assert.rejects(encryptBackupArchiveOpenPgp({ ...value.env, ...delta })); }
    finally { await cleanup(value); }
  }
  const checksum = await fixture();
  try {
    await writeFile(`${checksum.env.DATABASE_DUMP_PATH}.sha256`, `${"0".repeat(64)}\n`, { mode: 0o600 });
    await assert.rejects(encryptBackupArchiveOpenPgp(checksum.env), /SOURCE_CHECKSUM_MISMATCH/);
  } finally { await cleanup(checksum); }
  const overwrite = await fixture();
  try {
    await encryptBackupArchiveOpenPgp(overwrite.env);
    await assert.rejects(encryptBackupArchiveOpenPgp(overwrite.env));
  } finally { await cleanup(overwrite); }
});

test("rejects a secret-key export in the encryption environment", async () => {
  const value = await fixture();
  try {
    const secret = execFileSync("gpg", ["--no-options", "--homedir", value.owner,
      "--batch", "--pinentry-mode", "loopback", "--passphrase", "",
      "--export-secret-keys", value.fingerprint]);
    await writeFile(value.publicKeyPath, secret, { mode: 0o600 });
    await assert.rejects(encryptBackupArchiveOpenPgp(value.env), /RECIPIENT_REJECTED/);
  } finally { await cleanup(value); }
});
