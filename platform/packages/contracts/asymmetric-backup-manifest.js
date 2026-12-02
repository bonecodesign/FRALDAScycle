import { createPublicKey, timingSafeEqual, verify } from "node:crypto";

export const ASYMMETRIC_BACKUP_FORMAT = "fraldacycle.backup.openpgp.v1";
export const ASYMMETRIC_BACKUP_PURPOSE = "offsite-database-backup";
export const ASYMMETRIC_BACKUP_REPOSITORY = "bonecodesign/fraldacycle-backups-private";
export const ASYMMETRIC_BACKUP_PROJECT = "urbrtnenrsjvgqjhfhdj";
export const ASYMMETRIC_BACKUP_DESTINATION = "dropbox-app-folder-root";

const MAX_MANIFEST_BYTES = 4096;
const MAX_PUBLIC_KEY_BYTES = 4096;
const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024 * 1024;
const HEX_64 = /^[a-f0-9]{64}$/;
const SOURCE_SHA = /^[a-f0-9]{40}$/;
const RECIPIENT = /^[A-F0-9]{40}$/;
const RUN_ID = /^[1-9][0-9]{0,19}$/;
const ARCHIVE = /^fc-br-[A-Za-z0-9_-]{1,120}[.]dump[.]fcpgp$/;
const FIELDS = Object.freeze([
  "format", "purpose", "repository", "sourceSha", "runId", "runAttempt",
  "projectRef", "recipientFingerprint", "destination", "createdAt",
  "archiveName", "plaintextSha256", "plaintextBytes", "ciphertextSha256",
  "ciphertextBytes",
]);

function failure(code) { return new Error(`ASYMMETRIC_BACKUP_MANIFEST_${code}`); }

function exactObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype ||
      JSON.stringify(Object.keys(value).sort()) !== JSON.stringify([...FIELDS].sort())) {
    throw failure("SCHEMA_INVALID");
  }
}

function positiveInteger(value, maximum = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value > 0 && value <= maximum;
}

function exactUtcTimestamp(value) {
  if (typeof value !== "string" ||
      !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.]000Z$/.test(value)) return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
}

export function validateAsymmetricBackupManifest(value) {
  exactObject(value);
  if (value.format !== ASYMMETRIC_BACKUP_FORMAT ||
      value.purpose !== ASYMMETRIC_BACKUP_PURPOSE ||
      value.repository !== ASYMMETRIC_BACKUP_REPOSITORY ||
      value.projectRef !== ASYMMETRIC_BACKUP_PROJECT ||
      value.destination !== ASYMMETRIC_BACKUP_DESTINATION ||
      !SOURCE_SHA.test(value.sourceSha) || !RUN_ID.test(value.runId) ||
      value.sourceSha === "0".repeat(40) ||
      !positiveInteger(value.runAttempt, 100) ||
      !RECIPIENT.test(value.recipientFingerprint) ||
      value.recipientFingerprint === "0".repeat(40) ||
      !ARCHIVE.test(value.archiveName) ||
      !HEX_64.test(value.plaintextSha256) || !HEX_64.test(value.ciphertextSha256) ||
      value.plaintextSha256 === "0".repeat(64) || value.ciphertextSha256 === "0".repeat(64) ||
      !positiveInteger(value.plaintextBytes, MAX_ARCHIVE_BYTES) ||
      !positiveInteger(value.ciphertextBytes, MAX_ARCHIVE_BYTES) ||
      !exactUtcTimestamp(value.createdAt)) {
    throw failure("CONTENT_INVALID");
  }
  return Object.freeze(Object.fromEntries(FIELDS.map(field => [field, value[field]])));
}

export function canonicalAsymmetricBackupManifest(value) {
  const manifest = validateAsymmetricBackupManifest(value);
  const bytes = Buffer.from(JSON.stringify(manifest), "utf8");
  if (bytes.length === 0 || bytes.length > MAX_MANIFEST_BYTES) throw failure("SIZE_INVALID");
  return bytes;
}

export function verifyAsymmetricBackupManifest({ manifestBytes, signature, trustedPublicKey }) {
  if (!Buffer.isBuffer(manifestBytes) || manifestBytes.length === 0 ||
      manifestBytes.length > MAX_MANIFEST_BYTES || !Buffer.isBuffer(signature) ||
      signature.length !== 64 || typeof trustedPublicKey !== "string" ||
      Buffer.byteLength(trustedPublicKey, "utf8") > MAX_PUBLIC_KEY_BYTES) {
    throw failure("PROOF_INVALID");
  }
  let parsed, key;
  try {
    parsed = JSON.parse(manifestBytes.toString("utf8"));
    key = createPublicKey(trustedPublicKey);
  } catch { throw failure("PROOF_INVALID"); }
  const canonical = canonicalAsymmetricBackupManifest(parsed);
  if (canonical.length !== manifestBytes.length || !timingSafeEqual(canonical, manifestBytes) ||
      key.asymmetricKeyType !== "ed25519" || !verify(null, manifestBytes, key, signature)) {
    throw failure("PROOF_INVALID");
  }
  return validateAsymmetricBackupManifest(parsed);
}

export function assertAsymmetricBackupArtifact(manifest, { archiveName, sha256, bytes }) {
  const checked = validateAsymmetricBackupManifest(manifest);
  if (archiveName !== checked.archiveName || !HEX_64.test(sha256 ?? "") ||
      !positiveInteger(bytes, MAX_ARCHIVE_BYTES) || bytes !== checked.ciphertextBytes ||
      !timingSafeEqual(Buffer.from(sha256, "hex"), Buffer.from(checked.ciphertextSha256, "hex"))) {
    throw failure("ARTIFACT_MISMATCH");
  }
  return Object.freeze({ archiveName, sha256, bytes });
}
