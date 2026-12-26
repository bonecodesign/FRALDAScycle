import assert from "node:assert/strict";
import test from "node:test";
import { createIncidentDrillEvidence } from "../apps/api/incident-drill-evidence.js";
import { assessIncidentDrillSignoff } from "../apps/api/incident-drill-signoff.js";

const evidence = createIncidentDrillEvidence({
  version: "pilot-bh-local-2026.10.23", environment: "isolated-local", syntheticDataOnly: true,
  startedAt: "2026-10-23T10:00:00.000Z", scenario: "Falha sintética impede uma compra fictícia sem cobrança.", severity: "high",
  roles: { triage: "Triagem interna", technical: "Responsável técnico", substitute: "Substituto técnico" },
  internalChannel: "canal-interno-sintético",
  containment: { domain: "payments", version: 2, auditAction: "operations.paused", reason: "Contenção sintética confirmada no ambiente local." },
  recovery: { authorized: true, authorizedBy: "internal:founder", recoveredAt: "2026-10-23T10:10:00.000Z", auditAction: "operations.resumed", criterion: "Jornada sintética aprovada sem efeito externo." },
  findings: ["Bloqueio de novos compromissos confirmado."],
});
const complete = {
  evidence, humanObserved: true,
  roleAcceptances: [
    { role: "triage", participantRef: "internal:founder", accepted: true, acceptedAt: "2026-10-23T09:00:00Z" },
    { role: "technical", participantRef: "internal:technical", accepted: true, acceptedAt: "2026-10-23T09:01:00Z" },
    { role: "substitute", participantRef: "internal:substitute", accepted: true, acceptedAt: "2026-10-23T09:02:00Z" },
  ],
  observation: { observerRef: "internal:observer", observedAt: "2026-10-23T10:15:00Z" },
  decision: { outcome: "passed", decidedByRef: "internal:founder", decidedAt: "2026-10-23T10:20:00Z", rationale: "Todos os critérios internos do exercício foram observados." },
  findings: [],
};
const clock = () => Date.parse("2026-10-23T11:00:00Z");

test("requires human roles, independent observation and a formal decision", () => {
  assert.deepEqual(assessIncidentDrillSignoff(complete, clock), {
    status: "complete", launchAuthorized: false, blockers: [],
    notice: "Exercício humano registrado; a autorização de lançamento permanece em portão separado.",
  });
});

test("FC-440: only the accepted founder may sign the exercise decision", () => {
  for (const decidedByRef of ["internal:technical", "internal:substitute", "internal:observer", "internal:unrelated"]) {
    const result = assessIncidentDrillSignoff({ ...complete, decision: { ...complete.decision, decidedByRef } }, clock);
    assert.equal(result.status, "pending");
    assert.ok(result.blockers.includes("founder_decision_identity_required"));
    assert.equal(result.launchAuthorized, false);
  }
});

test("FC-440: valid evidence authorized by another person cannot complete founder signoff", () => {
  const otherEvidence = createIncidentDrillEvidence({
    ...evidence.record, recovery: { ...evidence.record.recovery, authorizedBy: "internal:technical" },
  });
  const result = assessIncidentDrillSignoff({ ...complete, evidence: otherEvidence }, clock);
  assert.equal(result.status, "pending");
  assert.ok(result.blockers.includes("founder_decision_identity_required"));
  assert.equal(result.launchAuthorized, false);
});

test("technical automation alone cannot complete the human exercise", () => {
  const result = assessIncidentDrillSignoff({ evidence }, clock);
  assert.equal(result.status, "pending");
  assert.equal(result.launchAuthorized, false);
  assert.ok(result.blockers.includes("human_observation_required"));
  assert.ok(result.blockers.includes("triage_acceptance_required"));
  assert.ok(result.blockers.includes("formal_decision_required"));
});

test("incident signoff rejects acceptance recorded after the exercise began", () => {
  const modified = structuredClone(complete);
  modified.roleAcceptances[0].acceptedAt = "2026-10-23T10:00:01Z";
  const result = assessIncidentDrillSignoff(modified, clock);
  assert.equal(result.status, "pending");
  assert.equal(result.launchAuthorized, false);
  assert.ok(result.blockers.includes("triage_acceptance_required"));
});

test("incident signoff rejects observation before technical recovery", () => {
  const result = assessIncidentDrillSignoff({
    ...complete,
    observation: { observerRef: "internal:observer", observedAt: "2026-10-23T10:09:00Z" },
  }, clock);
  assert.equal(result.status, "pending");
  assert.equal(result.launchAuthorized, false);
  assert.ok(result.blockers.includes("independent_observer_required"));
});

test("incident signoff rejects a decision taken before observation", () => {
  const result = assessIncidentDrillSignoff({
    ...complete,
    decision: { ...complete.decision, decidedAt: "2026-10-23T10:14:59Z" },
  }, clock);
  assert.equal(result.status, "pending");
  assert.equal(result.launchAuthorized, false);
  assert.ok(result.blockers.includes("formal_decision_required"));
});

test("incident signoff accepts equality at required boundaries without authorizing launch", () => {
  const result = assessIncidentDrillSignoff({
    ...complete,
    roleAcceptances: complete.roleAcceptances.map(item => ({ ...item, acceptedAt: "2026-10-23T10:00:00Z" })),
    observation: { observerRef: "internal:observer", observedAt: "2026-10-23T10:10:00Z" },
    decision: { ...complete.decision, decidedAt: "2026-10-23T10:10:00Z" },
  }, clock);
  assert.equal(result.status, "complete");
  assert.equal(result.launchAuthorized, false);
});

test("rejects tampering, accumulated roles and unresolved high-risk findings", () => {
  const result = assessIncidentDrillSignoff({
    ...complete,
    evidence: { ...evidence, sha256: "0".repeat(64) },
    roleAcceptances: complete.roleAcceptances.map(item => ({ ...item, participantRef: "internal:same-person" })),
    observation: { observerRef: "internal:same-person", observedAt: "2026-10-23T10:15:00Z" },
    findings: [{ severity: "critical", status: "open" }],
  }, clock);
  assert.equal(result.status, "pending");
  assert.ok(result.blockers.includes("verified_technical_evidence_required"));
  assert.ok(result.blockers.includes("distinct_role_holders_required"));
  assert.ok(result.blockers.includes("independent_observer_required"));
  assert.ok(result.blockers.includes("high_risk_findings_must_be_resolved"));
});

test("signoff distinguishes no findings from a missing or malformed report", () => {
  for (const findings of [undefined, null, {}, [null], [{}], [{severity:"CRITICAL",status:"open"}],
    [{severity:"high"}], [{severity:"low",status:""}], Array(1)]) {
    const result=assessIncidentDrillSignoff({...complete,findings},clock);
    assert.equal(result.status,"pending");
    assert.ok(result.blockers.includes("findings_review_required"));
    assert.equal(result.launchAuthorized,false);
  }
  for (const finding of [{severity:"critical",status:"resolved"},{severity:"low",status:"open"}]) {
    assert.equal(assessIncidentDrillSignoff({...complete,findings:[finding]},clock).status,"complete");
  }
});

test("malformed identities cannot stand in for distinct drill participants", () => {
  for (const change of [
    input=>{input.observation.observerRef=["internal:technical"];},
    input=>{input.roleAcceptances[1].participantRef=["internal:substitute"];},
    input=>{input.decision.rationale=[input.decision.rationale];},
    input=>{input.observation.observedAt=["2026-10-23T10:15:00Z"];},
  ]) {
    const input=structuredClone(complete);change(input);
    assert.equal(assessIncidentDrillSignoff(input,clock).status,"pending");
  }
});
