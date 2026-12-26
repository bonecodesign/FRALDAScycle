import assert from "node:assert/strict";
import test from "node:test";
import { inspectRecoveryObjectives, measureRecoveryDrill, validateRecoveryObjectives } from "../tools/recovery-objectives.mjs";

test("pilot recovery objectives are explicit but make no external readiness claim", async () => {
  const report = await inspectRecoveryObjectives();
  assert.equal(report.valid, true);
  assert.deepEqual(report.manifest.objectives, {
    backupIntervalMinutes: 60,
    rpoMinutes: 60,
    rtoMinutes: 240,
    immutableRetentionDays: 30,
    restoreDrillIntervalDays: 30
  });
  assert.equal(Object.values(report.manifest.activationGates).every((value) => value === false), true);
  assert.equal(Object.values(report.manifest.claims).every((value) => value === false), true);
});

test("recovery gate fails closed on optimistic claims and unsafe objectives", async () => {
  const { manifest } = await inspectRecoveryObjectives();
  const ready = structuredClone(manifest);
  ready.claims.productionReady = true;
  assert.equal(validateRecoveryObjectives(ready).valid, false);
  const weak = structuredClone(manifest);
  weak.objectives.backupIntervalMinutes = 120;
  assert.match(validateRecoveryObjectives(weak).errors.join(" "), /cannot exceed RPO/);
  const unknown = structuredClone(manifest);
  unknown.credentials = "must-not-exist";
  assert.deepEqual(validateRecoveryObjectives(unknown).errors, ["manifest shape is invalid"]);
});

test("recovery objectives reject malformed nested sections without claiming readiness", async () => {
  const { manifest } = await inspectRecoveryObjectives();
  for (const key of ["objectives", "activationGates", "claims"]) {
    for (const invalid of [null, 0, "invalid", [], true]) {
      const candidate = structuredClone(manifest);
      candidate[key] = invalid;
      const report = validateRecoveryObjectives(candidate);
      assert.equal(report.valid, false, key + " must reject " + String(invalid));
      assert.ok(report.errors.some(error => error.includes(key === "objectives" ? "objectives shape" : key === "activationGates" ? "activation gates" : "external readiness")));
    }
  }
});

test("recovery objectives reject optimistic external gates and invalid time targets", async () => {
  const { manifest } = await inspectRecoveryObjectives();
  for (const key of Object.keys(manifest.activationGates)) {
    const candidate = structuredClone(manifest);
    candidate.activationGates[key] = true;
    assert.equal(validateRecoveryObjectives(candidate).valid, false, key);
  }
  for (const [key, value] of [["backupIntervalMinutes", 0], ["rpoMinutes", -1], ["rtoMinutes", 1441], ["immutableRetentionDays", 29], ["restoreDrillIntervalDays", 91]]) {
    const candidate = structuredClone(manifest);
    candidate.objectives[key] = value;
    assert.equal(validateRecoveryObjectives(candidate).valid, false, key);
  }
});

test("approved pilot maximums cannot be weakened even together", async () => {
  const { manifest } = await inspectRecoveryObjectives();
  for (const patch of [
    { backupIntervalMinutes: 61, rpoMinutes: 61 },
    { rpoMinutes: 61 },
    { rtoMinutes: 241 },
    { restoreDrillIntervalDays: 31 },
  ]) {
    const candidate = structuredClone(manifest);
    Object.assign(candidate.objectives, patch);
    assert.equal(validateRecoveryObjectives(candidate).valid, false, JSON.stringify(patch));
  }
});

test("stricter pilot targets remain valid without claiming activation", async () => {
  const { manifest } = await inspectRecoveryObjectives();
  Object.assign(manifest.objectives, {
    backupIntervalMinutes: 30, rpoMinutes: 45, rtoMinutes: 120,
    immutableRetentionDays: 60, restoreDrillIntervalDays: 15,
  });
  assert.equal(validateRecoveryObjectives(manifest).valid, true);
});

const drill = {
  lastRecoveredAt:"2026-12-21T23:00:00Z",
  outageAt:"2026-12-22T00:00:00Z",
  serviceVerifiedAt:"2026-12-22T04:00:00Z",
};

test("drill measures from the recovered data point and the outage through service verification",async()=>{
  const {manifest}=await inspectRecoveryObjectives();
  const result=measureRecoveryDrill(manifest,drill);
  assert.deepEqual(result,{
    valid:true,dataLossMs:3600000,recoveryMs:14400000,withinRpo:true,withinRto:true,withinTargets:true,
    launchAuthorized:false,objectivesProven:false,externalRecoveryPerformed:false,
  });
  for(const [patch,rpo,rto] of [
    [{lastRecoveredAt:"2026-12-21T22:59:59.999Z"},false,true],
    [{serviceVerifiedAt:"2026-12-22T04:00:00.001Z"},true,false],
  ]){
    const measured=measureRecoveryDrill(manifest,{...drill,...patch});
    assert.equal(measured.withinRpo,rpo);
    assert.equal(measured.withinRto,rto);
    assert.equal(measured.withinTargets,false);
    assert.equal(measured.launchAuthorized,false);
  }
  manifest.objectives.rtoMinutes=120;
  assert.equal(measureRecoveryDrill(manifest,drill).withinRto,false);
});

test("incomplete or contradictory recovery evidence fails without echoing raw input",async()=>{
  const {manifest}=await inspectRecoveryObjectives();
  for(const change of [
    {lastRecoveredAt:"2026-12-22T00:01:00Z"}, {serviceVerifiedAt:drill.lastRecoveredAt},
    {outageAt:null},{outageAt:"2026-12-22T00:00:00"}, {lastRecoveredAt:"2026-02-30T00:00:00Z"},
    {extra:"private-fixture"},
  ]){
    const result=measureRecoveryDrill(manifest,{...drill,...change});
    assert.equal(result.valid,false);
    assert.equal(result.withinTargets,false);
    assert.equal(result.launchAuthorized,false);
    assert.doesNotMatch(JSON.stringify(result),/private-fixture|2026-/);
  }
  manifest.claims.productionReady=true;
  assert.equal(measureRecoveryDrill(manifest,drill).valid,false);
});
