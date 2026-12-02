import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  assertAsymmetricBackupArtifact,
  canonicalAsymmetricBackupManifest,
  verifyAsymmetricBackupManifest,
} from "../packages/contracts/asymmetric-backup-manifest.js";

const pair = generateKeyPairSync("ed25519");
const other = generateKeyPairSync("ed25519");
const publicPem = pair.publicKey.export({ type: "spki", format: "pem" });
const fixture = Object.freeze({
  format: "fraldacycle.backup.openpgp.v1",
  purpose: "offsite-database-backup",
  repository: "bonecodesign/fraldacycle-backups-private",
  sourceSha: "a".repeat(40),
  runId: "46870895412",
  runAttempt: 1,
  projectRef: "urbrtnenrsjvgqjhfhdj",
  recipientFingerprint: "A".repeat(40),
  destination: "dropbox-app-folder-root",
  createdAt: "2026-12-02T12:34:56.000Z",
  archiveName: "fc-br-46870895412-1.dump.fcpgp",
  plaintextSha256: "b".repeat(64),
  plaintextBytes: 65_557,
  ciphertextSha256: "c".repeat(64),
  ciphertextBytes: 65_908,
});

function proof(value = fixture, privateKey = pair.privateKey) {
  const manifestBytes = canonicalAsymmetricBackupManifest(value);
  return { manifestBytes, signature: sign(null, manifestBytes, privateKey), trustedPublicKey: publicPem };
}

test("accepts an exact canonical manifest signed by the trusted Ed25519 key", () => {
  const manifest = verifyAsymmetricBackupManifest(proof());
  assert.equal(manifest.sourceSha, fixture.sourceSha);
  assert.deepEqual(assertAsymmetricBackupArtifact(manifest, {
    archiveName: fixture.archiveName,
    sha256: fixture.ciphertextSha256,
    bytes: fixture.ciphertextBytes,
  }), {
    archiveName: fixture.archiveName,
    sha256: fixture.ciphertextSha256,
    bytes: fixture.ciphertextBytes,
  });
});

test("rejects a signature from an untrusted signer", () => {
  assert.throws(() => verifyAsymmetricBackupManifest(proof(fixture, other.privateKey)), /PROOF_INVALID/);
});

test("rejects non-canonical, extended and altered manifests", () => {
  const valid = proof();
  const reordered = Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(fixture).reverse())));
  assert.throws(() => verifyAsymmetricBackupManifest({ ...valid, manifestBytes: reordered }), /PROOF_INVALID/);
  assert.throws(() => canonicalAsymmetricBackupManifest({ ...fixture, extra: true }), /SCHEMA_INVALID/);
  assert.throws(() => canonicalAsymmetricBackupManifest({ ...fixture, sourceSha: "0".repeat(40) }), /CONTENT_INVALID/);
});

test("binds the signature to repository, run, project, recipient and destination", () => {
  for (const delta of [
    { repository: "other/repository" }, { runId: "0" }, { runAttempt: 0 },
    { projectRef: "other-project" }, { recipientFingerprint: "a".repeat(40) },
    { destination: "account-root" },
  ]) {
    assert.throws(() => canonicalAsymmetricBackupManifest({ ...fixture, ...delta }), /CONTENT_INVALID/);
  }
});

test("rejects malformed timestamps, unsafe names and impossible sizes", () => {
  for (const delta of [
    { createdAt: "2026-12-02T12:34:56Z" }, { createdAt: "2026-02-30T12:34:56.000Z" },
    { archiveName: "../backup.dump.fcpgp" }, { plaintextBytes: 0 },
    { ciphertextBytes: Number.MAX_SAFE_INTEGER },
  ]) {
    assert.throws(() => canonicalAsymmetricBackupManifest({ ...fixture, ...delta }), /CONTENT_INVALID/);
  }
});

test("rejects artifact substitution even with a valid manifest signature", () => {
  const manifest = verifyAsymmetricBackupManifest(proof());
  for (const artifact of [
    { archiveName: "fc-br-other.dump.fcpgp", sha256: fixture.ciphertextSha256, bytes: fixture.ciphertextBytes },
    { archiveName: fixture.archiveName, sha256: "d".repeat(64), bytes: fixture.ciphertextBytes },
    { archiveName: fixture.archiveName, sha256: fixture.ciphertextSha256, bytes: fixture.ciphertextBytes + 1 },
  ]) {
    assert.throws(() => assertAsymmetricBackupArtifact(manifest, artifact), /ARTIFACT_MISMATCH/);
  }
});

test("rejects non-Ed25519 trust material and malformed proof bytes", () => {
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const rsaPem = rsa.publicKey.export({ type: "spki", format: "pem" });
  const valid = proof();
  assert.throws(() => verifyAsymmetricBackupManifest({ ...valid, trustedPublicKey: rsaPem }), /PROOF_INVALID/);
  assert.throws(() => verifyAsymmetricBackupManifest({ ...valid, signature: Buffer.alloc(63) }), /PROOF_INVALID/);
  assert.throws(() => verifyAsymmetricBackupManifest({ ...valid, manifestBytes: Buffer.alloc(4097) }), /PROOF_INVALID/);
});
