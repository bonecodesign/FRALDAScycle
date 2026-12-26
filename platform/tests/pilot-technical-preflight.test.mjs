import assert from 'node:assert/strict';
import test from 'node:test';
import {inspectPilotTechnicalPreflight,validatePilotTechnicalPreflight} from '../tools/pilot-technical-preflight.mjs';

const human=['device-matrix','screen-reader-check','rollback-owner'];
const technical=['publish-search-negotiate','keyboard-check'];
const evidence={evidence:[...Array.from({length:16},(_,index)=>({id:`evidence-${index}`,status:'passed'})),...technical.map(id=>({id,status:'failed'})),...human.map(id=>({id,status:'skipped'}))]};
const recheck={schemaVersion:1,runId:"fixture-recheck",policy:{syntheticDataOnly:true,externalIntegrationsAllowed:false,realTransactionsAllowed:false,publicAccessAllowed:false},evidence:technical.map(id=>({id,status:'passed',source:'synthetic',proof:{pr:1,ciRun:2,currentMainCiRun:3,browserJob:4}})),humanValidationComplete:false,launchAuthorized:false};
const base={schemaVersion:1,sourceRunId:"fixture-recheck",policy:{syntheticDataOnly:true,externalIntegrationsAllowed:false,realTransactionsAllowed:false,publicAccessAllowed:false},coveredEvidenceIds:[...Array.from({length:16},(_,index)=>`evidence-${index}`),...technical],pendingEvidenceIds:human,humanValidationComplete:false,launchAuthorized:false};

test('current technical preflight covers 18 of 21 items without authorizing launch',async()=>{
  const report=await inspectPilotTechnicalPreflight();
  assert.equal(report.valid,true,report.errors.join('\n'));assert.equal(report.covered,18);assert.equal(report.pending,3);assert.equal(report.launchAuthorized,false);
});

test('preflight fails closed on launch, unsafe policy or missing human-only gates',()=>{
  for(const patch of [{launchAuthorized:true},{humanValidationComplete:true},{policy:{...base.policy,externalIntegrationsAllowed:true}},{pendingEvidenceIds:['rollback-owner']}]){
    const result=validatePilotTechnicalPreflight({...base,...patch},evidence,recheck);assert.equal(result.valid,false);
  }
});

test('technical recheck is exact, synthetic and cannot authorize launch',()=>{
  assert.equal(validatePilotTechnicalPreflight(base,evidence,recheck).valid,true);
  for(const patch of [
    {evidence:recheck.evidence.slice(0,1)},
    {evidence:recheck.evidence.map((item,index)=>index===0?{...item,status:'failed'}:item)},
    {evidence:recheck.evidence.map((item,index)=>index===0?{...item,source:'external'}:item)},
    {launchAuthorized:true},
    {humanValidationComplete:true},
    {policy:{...recheck.policy,realTransactionsAllowed:true}},
  ]){
    const result=validatePilotTechnicalPreflight(base,evidence,{...recheck,...patch});
    assert.equal(result.valid,false);
  }
});

test('pilot preflight refuses duplicated or malformed evidence claims',()=>{
  for(const patch of [
    {coveredEvidenceIds:[...base.coveredEvidenceIds,base.coveredEvidenceIds[0]]},
    {pendingEvidenceIds:[...base.pendingEvidenceIds,'rollback-owner']},
    {coveredEvidenceIds:null},
    {pendingEvidenceIds:['screen-reader-check',null]},
  ]){
    const result=validatePilotTechnicalPreflight({...base,...patch},evidence,recheck);
    assert.equal(result.valid,false);
    assert.match(result.errors.join(' | '),/unique string array/);
    assert.equal(result.launchAuthorized,false);
  }
});

test('pilot preflight rejects duplicate registry ids and stale failed evidence without recheck',()=>{
  const duplicated={evidence:evidence.evidence.map((item,index)=>index===20?{...item,id:'screen-reader-check'}:item)};
  assert.equal(validatePilotTechnicalPreflight(base,duplicated,recheck).valid,false);
  const noRecheck={...recheck,evidence:[]};
  const result=validatePilotTechnicalPreflight(base,evidence,noRecheck);
  assert.equal(result.valid,false);
  assert.match(result.errors.join(' | '),/technical recheck|covered evidence is not passed/);
  assert.equal(result.launchAuthorized,false);
});

test('technical approvals must match the recorded run and retain both browser references',async()=>{
  const {readFile}=await import('node:fs/promises');
  const read=name=>readFile(new URL('../config/'+name+'.json',import.meta.url),'utf8').then(JSON.parse);
  const [plan,register,result]=await Promise.all(['pilot-technical-preflight.v1','pilot-evidence.v1','pilot-technical-recheck-2026-12-22'].map(read));
  for(const change of [
    entry=>{entry.runId='another-run';},
    entry=>{delete entry.evidence[0].proof;},
    entry=>{entry.evidence[1].proof.browserJob=0;},
    entry=>{entry.evidence[0].proof.ciRun='unknown';},
    entry=>{entry.evidence[1]=null;},
  ]){
    const altered=structuredClone(result);change(altered);
    const report=validatePilotTechnicalPreflight(plan,register,altered);
    assert.equal(report.valid,false);
    assert.equal(report.launchAuthorized,false);
  }
});
