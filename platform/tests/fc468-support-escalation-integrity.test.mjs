import assert from 'node:assert/strict';
import test from 'node:test';
import {previewSupportEscalation} from '../packages/contracts/support-escalation-preview.js';

const ticket=(id,priority='normal')=>({id,priority,status:'open',first_response_at:null,first_response_due_at:'2026-11-19T14:00:00.000Z'});
const a='aaaaaaaa-1111-4111-8111-111111111111';
const b='bbbbbbbb-2222-4222-8222-222222222222';

test('rejects duplicate ticket IDs including case variants',()=>{
 for(const other of [a,a.toUpperCase()]){
  assert.throws(()=>previewSupportEscalation({tickets:[ticket(a),ticket(other,'critical')]}),/Duplicate ticket/);
 }
});

test('aggregate counts cannot contradict visible noncritical tickets',()=>{
 assert.throws(()=>previewSupportEscalation({tickets:[ticket(a)],overdueTotal:1,criticalOverdue:1}),/aggregate/);
 assert.throws(()=>previewSupportEscalation({tickets:[ticket(a),ticket(b,'critical')],overdueTotal:3,criticalOverdue:3}),/aggregate/);
});

test('valid partial preview preserves hidden critical counts and never activates dispatch',()=>{
 const result=previewSupportEscalation({tickets:[ticket(a),ticket(b,'critical')],overdueTotal:4,criticalOverdue:3});
 assert.equal(result.overdueTotal,4);
 assert.equal(result.criticalOverdue,3);
 assert.equal(result.preventionPreview.threeCriticalOverdue,true);
 assert.equal(result.preventionPreview.humanDecisionRequired,true);
 for(const key of ['externalDispatchAuthorized','internalDispatchAuthorized','automaticPauseAuthorized','sendAttempted','staffingVerified'])assert.equal(result[key],false);
 assert.deepEqual(result.routes.map(x=>x.ticketId),[b,a]);
});

test('complete and empty previews retain ordinary counts',()=>{
 const complete=previewSupportEscalation({tickets:[ticket(a),ticket(b,'critical')]});
 assert.equal(complete.overdueTotal,2);
 assert.equal(complete.criticalOverdue,1);
 assert.equal(previewSupportEscalation().overdueTotal,0);
});
