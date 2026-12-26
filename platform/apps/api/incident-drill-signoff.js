import { verifyIncidentDrillEvidence } from "./incident-drill-evidence.js";

const REQUIRED_ROLES = Object.freeze(["triage", "technical", "substitute"]);
const OUTCOMES = new Set(["passed", "repeat", "no-go"]);
const REF = /^[a-z0-9][a-z0-9._:-]{2,79}$/i;

const validRef = value => typeof value === "string" && REF.test(value);
const SEVERITIES = new Set(["low", "medium", "high", "critical"]);

function validPastTimestamp(value, now) {
  if (typeof value !== "string") return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed <= now;
}

export function assessIncidentDrillSignoff(input, clock = Date.now) {
  const blockers = [];
  const now = clock();
  const verifiedEvidence = verifyIncidentDrillEvidence(input?.evidence);
  if (!verifiedEvidence) blockers.push("verified_technical_evidence_required");
  const startedAt = verifiedEvidence ? Date.parse(input.evidence.record.startedAt) : NaN;
  const recoveredAt = verifiedEvidence ? Date.parse(input.evidence.record.recovery.recoveredAt) : NaN;
  if (input?.humanObserved !== true) blockers.push("human_observation_required");

  const acceptances = Array.isArray(input?.roleAcceptances) ? input.roleAcceptances : [];
  const acceptedRefs = new Set();
  let founderRef;
  for (const role of REQUIRED_ROLES) {
    const matching = acceptances.filter(item => item?.role === role);
    if (matching.length !== 1 || matching[0]?.accepted !== true || !validRef(matching[0].participantRef) ||
        !validPastTimestamp(matching[0]?.acceptedAt, now) ||
        (verifiedEvidence && Date.parse(matching[0].acceptedAt) > startedAt)) {
      blockers.push(`${role}_acceptance_required`);
    } else {
      acceptedRefs.add(matching[0].participantRef);
      if (role === "triage") founderRef = matching[0].participantRef;
    }
  }
  if (acceptedRefs.size !== REQUIRED_ROLES.length) blockers.push("distinct_role_holders_required");

  const observerRef = input?.observation?.observerRef;
  const observedAt = Date.parse(String(input?.observation?.observedAt ?? ""));
  if (!validRef(observerRef) || acceptedRefs.has(observerRef) ||
      !validPastTimestamp(input?.observation?.observedAt, now) ||
      (verifiedEvidence && observedAt < recoveredAt)) {
    blockers.push("independent_observer_required");
  }

  const outcome = input?.decision?.outcome;
  if (!OUTCOMES.has(outcome) || !validRef(input?.decision?.decidedByRef) ||
      !validPastTimestamp(input?.decision?.decidedAt, now) ||
      (Number.isFinite(observedAt) && Date.parse(String(input?.decision?.decidedAt ?? "")) < observedAt) ||
      typeof input?.decision?.rationale !== "string" || input.decision.rationale.trim().length < 20) {
    blockers.push("formal_decision_required");
  }
  // The approved triage role belongs to the founder, who alone records the final decision.
  // Bind both recovery and signoff to that same accepted reference; this is structural
  // consistency, not proof of real identity or human attendance.
  if (!founderRef || input?.decision?.decidedByRef !== founderRef ||
      (verifiedEvidence && input.evidence.record.recovery.authorizedBy !== founderRef)) {
    blockers.push("founder_decision_identity_required");
  }
  // An explicit empty review is different from missing or unreadable findings.
  if (!Array.isArray(input?.findings)) {
    blockers.push("findings_review_required");
  } else {
    for (const item of input.findings) {
      if (!SEVERITIES.has(item?.severity) || typeof item?.status !== "string" || !item.status.trim()) {
        blockers.push("findings_review_required");
      }
      if (outcome === "passed" && ["high", "critical"].includes(item?.severity) && item.status !== "resolved") {
        blockers.push("high_risk_findings_must_be_resolved");
      }
    }
  }

  const uniqueBlockers = Object.freeze([...new Set(blockers)]);
  return Object.freeze({
    status: uniqueBlockers.length === 0 ? "complete" : "pending",
    launchAuthorized: false,
    blockers: uniqueBlockers,
    notice: uniqueBlockers.length === 0
      ? "Exercício humano registrado; a autorização de lançamento permanece em portão separado."
      : "Exercício humano ainda não comprovado.",
  });
}
