import { readFile } from "node:fs/promises";
import { isMainModule } from "../packages/contracts/main-module.js";

const exactKeys = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

export function validateRecoveryObjectives(value) {
  const errors = [];
  if (!exactKeys(value, ["schemaVersion", "status", "scope", "objectives", "activationGates", "claims"])) {
    return { valid: false, errors: ["manifest shape is invalid"] };
  }
  if (value.schemaVersion !== 1) errors.push("schemaVersion must equal 1");
  if (value.status !== "preactivation-target") errors.push("status must remain preactivation-target");
  if (value.scope !== "pilot-bh") errors.push("scope must equal pilot-bh");
  const objectiveKeys = ["backupIntervalMinutes", "rpoMinutes", "rtoMinutes", "immutableRetentionDays", "restoreDrillIntervalDays"];
  if (!exactKeys(value.objectives, objectiveKeys)) errors.push("objectives shape is invalid");
  else {
    const o = value.objectives;
    for (const key of objectiveKeys) if (!Number.isInteger(o[key]) || o[key] < 1) errors.push(`objectives.${key} must be a positive integer`);
    if (o.backupIntervalMinutes > o.rpoMinutes) errors.push("backup interval cannot exceed RPO");
    if (o.backupIntervalMinutes > 60) errors.push("backup interval cannot exceed 60 minutes");
    if (o.rpoMinutes > 60) errors.push("RPO cannot exceed 60 minutes");
    if (o.rtoMinutes > 240) errors.push("RTO cannot exceed 240 minutes");
    if (o.immutableRetentionDays < 30 || o.immutableRetentionDays > 365) errors.push("immutable retention must be between 30 and 365 days");
    if (o.restoreDrillIntervalDays > 30) errors.push("restore drill interval cannot exceed 30 days");
  }
  const gates = ["externalStorageProvisioned", "kmsProvisioned", "vaultProvisioned", "operatorAccessApproved", "scheduledBackupVerified", "externalRestoreVerified", "alertsVerified"];
  if (!exactKeys(value.activationGates, gates) || gates.some((key) => value.activationGates[key] !== false)) errors.push("all external activation gates must remain false before provisioning");
  const claims = ["productionReady", "objectivesProven", "externalRecoveryPerformed"];
  if (!exactKeys(value.claims, claims) || claims.some((key) => value.claims[key] !== false)) errors.push("preactivation manifest cannot claim external readiness");
  return Object.freeze({ valid: errors.length === 0, errors: Object.freeze(errors) });
}

export async function inspectRecoveryObjectives(path = new URL("../config/recovery-objectives.v1.json", import.meta.url)) {
  const manifest = JSON.parse(await readFile(path, "utf8"));
  return { manifest, ...validateRecoveryObjectives(manifest) };
}

// Only a time comparison for a single drill. Never open an archive or use
// backup completion time in place of the last verified recovered data point.
function utcMillis(value) {
  const match = typeof value === "string" && /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!match) return NaN;
  const ms = Date.parse(value);
  const expected = match[1] + "." + (match[2] ?? "").padEnd(3, "0") + "Z";
  return Number.isFinite(ms) && new Date(ms).toISOString() === expected ? ms : NaN;
}

export function measureRecoveryDrill(manifest, drill) {
  const limits = {objectivesProven:false, externalRecoveryPerformed:false, launchAuthorized:false};
  if (!validateRecoveryObjectives(manifest).valid ||
      !exactKeys(drill, ["lastRecoveredAt", "outageAt", "serviceVerifiedAt"])) {
    return Object.freeze({...limits, valid:false, withinTargets:false});
  }
  const point = utcMillis(drill.lastRecoveredAt);
  const outage = utcMillis(drill.outageAt);
  const verified = utcMillis(drill.serviceVerifiedAt);
  if (!(point <= outage && outage <= verified)) {
    return Object.freeze({...limits, valid:false, withinTargets:false});
  }
  const dataLossMs = outage - point;
  const recoveryMs = verified - outage;
  const withinRpo = dataLossMs <= manifest.objectives.rpoMinutes * 60_000;
  const withinRto = recoveryMs <= manifest.objectives.rtoMinutes * 60_000;
  return Object.freeze({
    ...limits, valid:true, dataLossMs, recoveryMs, withinRpo, withinRto,
    withinTargets:withinRpo && withinRto,
  });
}

if (isMainModule(import.meta.url)) {
  try {
    if (process.argv[2] === "--drill") {
      const {manifest} = await inspectRecoveryObjectives();
      const [lastRecoveredAt, outageAt, serviceVerifiedAt] = process.argv.slice(3);
      const result = measureRecoveryDrill(manifest, process.argv.length === 6
        ? {lastRecoveredAt, outageAt, serviceVerifiedAt} : null);
      console.log(JSON.stringify(result, null, 2));
      if (!result.withinTargets) process.exitCode = 1;
    } else {
      const report = await inspectRecoveryObjectives(process.argv[2]);
      console.log(JSON.stringify({ valid: report.valid, errors: report.errors,
        objectives: report.valid ? report.manifest.objectives : undefined }, null, 2));
      if (!report.valid) process.exitCode = 1;
    }
  } catch {
    console.error(JSON.stringify({ valid: false, errors: ["invalid recovery input"], launchAuthorized:false }, null, 2));
    process.exitCode = 1;
  }
}
