// FIN-04 contract rehearsal only. Deliberately no network or actual payment data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {planSandboxMutation,heldRefundOfflineReference as reference} from '../tools/pagbank-held-refund-idempotency-policy.mjs';

const plan = step => planSandboxMutation({reference,step,environment:'sandbox'});
const orderBody = Object.freeze({reference,amount:1000});
function simulatedProvider(){
  const ledger=new Map();
  return {
    get effects(){return ledger.size;},
    perform({idempotencyKey,step},body,{loseResponse=false}={}){
      const serialized=JSON.stringify(body);
      const prior=ledger.get(idempotencyKey);
      if(prior){if(prior.serialized!==serialized) throw Error('payload changed');return prior.response;}
      const response=Object.freeze({id:'mock-'+step,status:'accepted'});
      ledger.set(idempotencyKey,{serialized,response});
      if(loseResponse) throw Error('simulated 502 after commit');
      return response;
    }
  };
}
test('simulated 502 after commit: same key recovers same result with one effect',()=>{
  const mock=simulatedProvider();
  assert.throws(()=>mock.perform(plan('order-create'),orderBody,{loseResponse:true}),/502/);
  assert.equal(mock.effects,1);
  const recovered=mock.perform(plan('order-create'),orderBody);
  assert.equal(recovered.id,'mock-order-create');
  assert.equal(mock.effects,1);
});
test('a changed body with an existing key is refused by mock',()=>{
  const mock=simulatedProvider();
  mock.perform(plan('order-create'),orderBody);
  assert.throws(()=>mock.perform(plan('order-create'),{...orderBody,amount:2000}),/payload changed/);
  assert.equal(mock.effects,1);
});
test('refund is a separate logical effect; retry does not duplicate it',()=>{
  const mock=simulatedProvider();
  const order=mock.perform(plan('order-create'),orderBody);
  const refund={orderId:order.id,amount:1000};
  assert.throws(()=>mock.perform(plan('held-refund'),refund,{loseResponse:true}),/502/);
  const result=mock.perform(plan('held-refund'),refund);
  assert.equal(result.id,'mock-held-refund');
  assert.equal(mock.effects,2);
});
test('unresolved legacy reference is not permitted even in mock',()=>{
  assert.throws(()=>planSandboxMutation({reference:'fc-pagbank-custody-refund-50690532396',step:'order-create',environment:'sandbox'}),/ambiguous/);
});
