import test from 'node:test';
import assert from 'node:assert/strict';
import {planSandboxMutation, heldRefundOfflineReference as reference} from '../tools/pagbank-held-refund-idempotency-policy.mjs';
const input={reference,step:'order-create',environment:'sandbox'};
test('stable key for the same named logical operation',()=>{
  assert.equal(planSandboxMutation(input).idempotencyKey,planSandboxMutation({...input}).idempotencyKey);
});
test('separate order and refund keys',()=>{
  assert.notEqual(planSandboxMutation(input).idempotencyKey,planSandboxMutation({...input,step:'held-refund'}).idempotencyKey);
});
test('key is a 64-character hexadecimal value',()=>assert.match(planSandboxMutation(input).idempotencyKey,/^[a-f0-9]{64}$/));
test('prior unresolved order and divergent references are refused',()=>{
  for (const bad of ['fc-pagbank-custody-refund-50690532396','new-run-123','']) assert.throws(()=>planSandboxMutation({...input,reference:bad}));
});
test('production, missing environment and unexpected step are refused',()=>{
  for (const bad of ['production',undefined]) assert.throws(()=>planSandboxMutation({...input,environment:bad}));
  assert.throws(()=>planSandboxMutation({...input,step:'release'}));
});
test('offline plan cannot authorize dispatch and is immutable',()=>{
  const result=planSandboxMutation(input);
  assert.equal(result.dispatchAllowed,false);
  assert.ok(Object.isFrozen(result));
  assert.throws(()=>{result.dispatchAllowed=true;},TypeError);
});
