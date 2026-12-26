import {readFile} from 'node:fs/promises';
import {isMainModule} from '../packages/contracts/main-module.js';

const safePolicy=policy=>policy?.syntheticDataOnly===true&&policy.externalIntegrationsAllowed===false&&policy.realTransactionsAllowed===false&&policy.publicAccessAllowed===false;
const technicalRecheckIds=Object.freeze(['publish-search-negotiate','keyboard-check']);
const humanOnlyIds=Object.freeze(['device-matrix','screen-reader-check','rollback-owner']);

export function validatePilotTechnicalPreflight(preflight,evidenceRegister,technicalRecheck={evidence:[]}){
  const errors=[];
  if(preflight?.schemaVersion!==1)errors.push('schemaVersion must equal 1');
  if(!safePolicy(preflight?.policy))errors.push('preflight policy must remain synthetic and isolated');
  if(preflight?.humanValidationComplete!==false)errors.push('humanValidationComplete must remain false');
  if(preflight?.launchAuthorized!==false)errors.push('launchAuthorized must remain false');
  if(!safePolicy(technicalRecheck?.policy))errors.push('technical recheck policy must remain synthetic and isolated');
  if(technicalRecheck?.humanValidationComplete!==false||technicalRecheck?.launchAuthorized!==false)errors.push('technical recheck cannot authorize human validation or launch');
  const registeredEvidence=Array.isArray(evidenceRegister?.evidence)?evidenceRegister.evidence:[];
  const registeredIds=registeredEvidence.map(item=>item?.id);
  const coveredIds=Array.isArray(preflight?.coveredEvidenceIds)?preflight.coveredEvidenceIds:[];
  const pendingIds=Array.isArray(preflight?.pendingEvidenceIds)?preflight.pendingEvidenceIds:[];
  const rechecked=Array.isArray(technicalRecheck?.evidence)?technicalRecheck.evidence:[];
  const recheckedIds=rechecked.map(item=>item?.id);
  if(registeredEvidence.length!==21||registeredIds.some(id=>typeof id!=='string'||!id.trim())||
     new Set(registeredIds).size!==registeredIds.length)errors.push('evidence register must contain 21 distinct valid identifiers');
  if(!Array.isArray(preflight?.coveredEvidenceIds)||coveredIds.some(id=>typeof id!=='string'||!id.trim())||
     new Set(coveredIds).size!==coveredIds.length)errors.push('covered evidence ids must be a unique string array');
  if(!Array.isArray(preflight?.pendingEvidenceIds)||pendingIds.some(id=>typeof id!=='string'||!id.trim())||
     new Set(pendingIds).size!==pendingIds.length)errors.push('pending evidence ids must be a unique string array');
  if(rechecked.length!==technicalRecheckIds.length||new Set(recheckedIds).size!==recheckedIds.length||
     technicalRecheckIds.some(id=>!recheckedIds.includes(id))||rechecked.some(item=>item?.status!=='passed'||item?.source!=='synthetic'))
    errors.push('technical recheck must contain the two exact passed synthetic evidences');
  // Cross-check the provenance of the supplement, without changing the historical run.
  const proofIds=['pr','ciRun','currentMainCiRun','browserJob'];
  if(technicalRecheck?.schemaVersion!==1||typeof preflight?.sourceRunId!=='string'||
     !preflight.sourceRunId.trim()||technicalRecheck?.runId!==preflight.sourceRunId||
     rechecked.some(item=>proofIds.some(key=>!Number.isSafeInteger(item?.proof?.[key])||item.proof[key]<1)))
    errors.push('technical recheck must reference its run, PR and browser evidence');
  const required=new Set(registeredIds);
  const covered=new Set(coveredIds),pending=new Set(pendingIds);
  const latest=new Map();
  for(const item of [...registeredEvidence,...rechecked])if(item?.id)latest.set(item.id,item);
  for(const id of covered)if(pending.has(id))errors.push(`evidence cannot be covered and pending: ${id}`);
  for(const id of [...covered,...pending])if(!required.has(id))errors.push(`unknown evidence: ${id}`);
  for(const id of required)if(!covered.has(id)&&!pending.has(id))errors.push(`unclassified evidence: ${id}`);
  for(const id of covered)if(latest.get(id)?.status!=='passed')errors.push(`covered evidence is not passed: ${id}`);
  if(covered.size!==18)errors.push('verified technical coverage must equal 18');
  if(pending.size!==3||humanOnlyIds.some(id=>!pending.has(id)))errors.push('human-only evidence must remain pending');
  return Object.freeze({valid:errors.length===0,errors:Object.freeze(errors),covered:covered.size,pending:pending.size,launchAuthorized:false});
}

export async function inspectPilotTechnicalPreflight(
  preflightPath=new URL('../config/pilot-technical-preflight.v1.json',import.meta.url),
  evidencePath=new URL('../config/pilot-evidence.v1.json',import.meta.url),
  technicalRecheckPath=new URL('../config/pilot-technical-recheck-2026-12-22.json',import.meta.url),
){
  const [preflight,evidenceRegister,technicalRecheck]=await Promise.all([preflightPath,evidencePath,technicalRecheckPath].map(path=>readFile(path,'utf8').then(JSON.parse)));
  return {preflight,...validatePilotTechnicalPreflight(preflight,evidenceRegister,technicalRecheck)};
}

if(isMainModule(import.meta.url)){
  const report=await inspectPilotTechnicalPreflight();
  console.log(JSON.stringify({valid:report.valid,errors:report.errors,covered:report.covered,pending:report.pending,launchAuthorized:false},null,2));
  if(!report.valid)process.exitCode=1;
}
