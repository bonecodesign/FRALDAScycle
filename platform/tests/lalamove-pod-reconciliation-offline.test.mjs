import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateLalamoveSnapshot} from '../tools/lalamove-pod-reconciliation-offline.mjs';
const now=Date.parse('2026-12-05T21:00:00Z');
const binding={orderId:'o1',quotationId:'q1',recipientStopId:'s2'};
const snapshot=()=>({orderId:'o1',quotationId:'q1',status:'COMPLETED',stops:[{stopId:'s1'},{stopId:'s2',POD:{status:'DELIVERED',image:'https://example.test/private-proof',deliveredAt:'2026-12-05T20:59:00Z'}}]});
const evaluate=(s,previousStatus='PICKED_UP')=>evaluateLalamoveSnapshot({binding,snapshot:s,previousStatus,now});
test('correct stop and completed order only produce proof metadata candidate',()=>{
 const s=snapshot();
 for(const status of ['DELIVERED','SIGNED']){
  s.stops[1].POD.status=status;
  const r=evaluate(s);
  assert.deepEqual(r,{decision:'proof_metadata_observed',providerStatus:'COMPLETED',proofCandidate:true,recipientConfirmed:false,financialReleaseAllowed:false});
  assert.ok(!JSON.stringify(r).includes('private-proof'));
 }
});
test('wrong order, quote, stop or duplicate stop requires review',()=>{
 for(const edit of [s=>s.orderId='o2',s=>s.quotationId='q2',s=>s.stops[1].stopId='s3',s=>s.stops[0].stopId='s2',s=>s.stops.reverse()]){
  const s=snapshot();edit(s);assert.equal(evaluate(s).decision,'manual_review');
 }
});
test('missing, failed, insecure or future proof is not a candidate',()=>{
 for(const edit of [s=>delete s.stops[1].POD,s=>s.stops[1].POD.status='FAILED',s=>s.stops[1].POD.image='http://example.test/pod',s=>s.stops[1].POD.image='https://a:b@example.test/pod',s=>s.stops[1].POD.deliveredAt='2026-12-06T00:00:00Z']){
  const s=snapshot();edit(s);assert.equal(evaluate(s).decision,'proof_pending');
 }
});
test('cancelled order never establishes proof or authorizes payout',()=>{
 const s=snapshot();s.status='CANCELED';
 const r=evaluate(s);assert.equal(r.proofCandidate,false);assert.equal(r.financialReleaseAllowed,false);
});
test('regression or conflicting terminal status requires manual review',()=>{
 const s=snapshot();s.status='ON_GOING';
 assert.equal(evaluate(s).decision,'manual_review');
 assert.equal(evaluate(s,'COMPLETED').decision,'manual_review');
 assert.equal(evaluate(snapshot(),'CANCELED').decision,'manual_review');
 assert.equal(evaluate(snapshot(),'COMPLETED').decision,'proof_metadata_observed');
});

test('proof metadata requires a real UTC calendar instant and a single image string',()=>{
 for(const change of [
  pod=>{pod.deliveredAt='2026-02-30T14:15:16Z';},
  pod=>{pod.deliveredAt='2026-12-04T24:00:00Z';},
  pod=>{pod.image=[pod.image];},
  pod=>{pod.image='https:example.test/image';},
 ]){
  const s=snapshot();change(s.stops[1].POD);
  const result=evaluate(s);
  assert.equal(result.decision,'proof_pending');
  assert.equal(result.proofCandidate,false);
  assert.equal(result.financialReleaseAllowed,false);
 }
 const s=snapshot();s.stops[1].POD.deliveredAt='2024-02-29T12:00:00.1Z';
 assert.equal(evaluate(s).proofCandidate,true);
});

test('a missing pickup or destination never produces a proof candidate',()=>{
 for(const index of [0,1]){
  const s=snapshot();delete s.stops[index];
  assert.equal(evaluate(s).decision,'manual_review');
 }
});
