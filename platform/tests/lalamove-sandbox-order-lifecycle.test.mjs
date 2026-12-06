import test from 'node:test';
import assert from 'node:assert/strict';
import { sandboxOrderLifecycle } from '../tools/lalamove-sandbox-order-lifecycle.mjs';
const now=()=>1700000000000;
const config={key:'pk_test_fake',secret:'sk_test_fake',now,confirmation:'SYNTHETIC_ORDER_LIFECYCLE'};
const json=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>({data})});
const quote=()=>json(201,{quotationId:'q1',serviceType:'LALAGO',expiresAt:new Date(now()+300000).toISOString(),stops:[{stopId:'s1'},{stopId:'s2'}],priceBreakdown:{currency:'BRL',total:'5.12'}});
test('one synthetic order, matching detail, cancellation and terminal verification',async()=>{
 const calls=[];
 const result=await sandboxOrderLifecycle({...config,fetchImpl:async(url,options)=>{
  calls.push([url,options.method]);
  assert.equal(options.redirect,'error');
  assert.ok(url.startsWith('https://rest.sandbox.lalamove.com/'));
  if(calls.length===1)return quote();
  if(calls.length===2){
   const data=JSON.parse(options.body).data;
   assert.equal(data.isPODEnabled,true);
   assert.equal(data.quotationId,'q1');
   assert.equal(data.sender.phone,'00000000000');
   return json(201,{orderId:'o1'});
  }
  if(calls.length===3)return json(200,{orderId:'o1',status:'ASSIGNING_DRIVER'});
  if(calls.length===4)return {status:204};
  return json(200,{orderId:'o1',status:'CANCELED'});
 }});
 assert.deepEqual(calls.map(x=>x[1]),['POST','POST','GET','DELETE','GET']);
 assert.deepEqual(result,{ok:true,initial:'ASSIGNING_DRIVER',final:'CANCELED',podRequested:true,calls:5});
});
test('rejects production credentials or missing confirmation without network',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;};
 for(const overrides of [{key:'pk_prod_fake'},{secret:'sk_prod_fake'},{confirmation:''}])assert.equal((await sandboxOrderLifecycle({...config,...overrides,fetchImpl})).reason,'guard_rejected');
 assert.equal(calls,0);
});
test('timeout on creation never retries or assumes cancellation',async()=>{
 let calls=0;
 const result=await sandboxOrderLifecycle({...config,fetchImpl:async()=>{if(++calls===1)return quote();throw Error('timeout');}});
 assert.equal(result.reason,'order_state_uncertain_no_retry');
 assert.equal(calls,2);
});
test('different order or non-cancelable state does not send DELETE',async()=>{
 for(const data of [{orderId:'other',status:'ASSIGNING_DRIVER'},{orderId:'o1',status:'PICKED_UP'}]){
  const calls=[];
  const result=await sandboxOrderLifecycle({...config,fetchImpl:async(url,o)=>{calls.push(o.method);return calls.length===1?quote():calls.length===2?json(201,{orderId:'o1'}):json(200,data);}});
  assert.equal(result.ok,false);
  assert.deepEqual(calls,['POST','POST','GET']);
 }
});
test('cancellation requires terminal status confirmation',async()=>{
 let calls=0;
 const result=await sandboxOrderLifecycle({...config,fetchImpl:async()=>{switch(++calls){case 1:return quote();case 2:return json(201,{orderId:'o1'});case 3:return json(200,{orderId:'o1',status:'ASSIGNING_DRIVER'});case 4:return {status:204};default:return json(200,{orderId:'o1',status:'ASSIGNING_DRIVER'});}}});
 assert.equal(result.ok,false);
 assert.equal(calls,5);
});
