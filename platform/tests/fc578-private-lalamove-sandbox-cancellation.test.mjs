import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPrivateFileJournal,runOneSandboxCancellation} from '../tools/fc578-private-lalamove-sandbox-cancellation.mjs';

const base={approval:'FC578_ONE_SANDBOX_ORDER_CANCEL',key:'pk_test_fixture',secret:'sk_test_fixture',phone:'+5531999999999',now:()=>Date.parse('2030-01-01T00:00:00Z'),runId:'test-fixture'};
const quote={quotationId:'q_fixture',expiresAt:'2030-01-01T00:05:00Z',serviceType:'LALAGO',priceBreakdown:{currency:'BRL',total:'12.00'},stops:[{stopId:'a'},{stopId:'b'}]};
function fixture({price='12.00',failOrder=false,initial='ASSIGNING_DRIVER'}={}){
 const calls=[],events=[];
 const journal={inspect:async()=>({state:events.length?'used':'empty'}),reserve:async r=>{events.push('reserve');assert.equal(r.quotationId,'q_fixture');return {state:'creation_uncertain'};},bindOrder:async r=>{events.push('bind');assert.equal(r.orderId,'o_fixture');return {state:'order_bound'};},recordTerminal:async r=>{events.push('terminal');assert.equal(r.status,'CANCELED');return {state:'terminal'};}};
 let reads=0;
 const fetchImpl=async(url,o)=>{
  calls.push(o.method);
  assert.equal(new URL(url).origin,'https://rest.sandbox.lalamove.com');
  assert.equal(o.redirect,'error');
  if(url.endsWith('/quotations'))return Response.json({data:{...quote,priceBreakdown:{currency:'BRL',total:price}}},{status:201});
  if(url.endsWith('/orders')){
   assert.deepEqual(events,['reserve']);
   const data=JSON.parse(o.body).data;assert.equal(data.sender.phone,base.phone);assert.equal(data.recipients[0].phone,base.phone);
   if(failOrder)throw Error('synthetic timeout');
   return Response.json({data:{orderId:'o_fixture'}},{status:201});
  }
  assert.ok(events.includes('bind'));
  assert.ok(url.endsWith('/orders/o_fixture'));
  return o.method==='DELETE'?new Response(null,{status:204}):Response.json({data:{orderId:'o_fixture',status:++reads===1?initial:'CANCELED'}});
 };
 return {calls,events,journal,fetchImpl};
}
test('FC578 exactly one simulated order, durable reserve before POST and confirmed cancellation',async()=>{
 const f=fixture(),r=await runOneSandboxCancellation({...base,...f});
 assert.equal(r.ok,true);assert.equal(r.final,'CANCELED');assert.equal(r.financialReleaseAllowed,false);
 assert.deepEqual(f.calls,['POST','POST','GET','DELETE','GET']);assert.deepEqual(f.events,['reserve','bind','terminal']);
 assert.doesNotMatch(JSON.stringify(r),/fixture|5531|pk_test|sk_test/);
 const retry=await runOneSandboxCancellation({...base,...f});assert.equal(retry.reason,'slot_already_used');assert.equal(f.calls.length,5);
});
test('FC578 rejects production, missing permission and invalid contact before network',async()=>{
 for(const patch of [{key:'pk_prod_fixture'},{secret:'sk_prod_fixture'},{approval:''},{phone:'00000000000'}]){
  const f=fixture();const r=await runOneSandboxCancellation({...base,...f,...patch});assert.equal(r.ok,false);assert.equal(f.calls.length,0);
 }
});
test('FC578 cap and uncertain outcome block repeated order',async()=>{
 const high=fixture({price:'50.01'});assert.equal((await runOneSandboxCancellation({...base,...high})).reason,'quote_rejected');assert.deepEqual(high.calls,['POST']);
 const f=fixture({failOrder:true});assert.equal((await runOneSandboxCancellation({...base,...f})).reason,'reconciliation_required');assert.equal((await runOneSandboxCancellation({...base,...f})).reason,'slot_already_used');assert.deepEqual(f.calls,['POST','POST']);
 const busy=fixture({initial:'ON_GOING'});assert.equal((await runOneSandboxCancellation({...base,...busy})).reason,'reconciliation_required');assert.deepEqual(busy.calls,['POST','POST','GET']);
});
test('FC578 persistent exclusive journal survives reopened executor and refuses duplicate reserve',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fc578-'));
 try{
  const a=await createPrivateFileJournal(dir),b=await createPrivateFileJournal(dir);
  const intent={runId:'r_fixture',quotationId:'q_fixture',requestId:'req_fixture'};
  const outcomes=await Promise.allSettled([a.reserve(intent),b.reserve(intent)]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await (await createPrivateFileJournal(dir)).inspect()).state,'used');
  assert.deepEqual(JSON.parse(await readFile(join(dir,'fc578-intent.json'),'utf8')),intent);
  await a.bindOrder({requestId:'req_fixture',orderId:'o_fixture'});
  await a.recordTerminal({orderId:'o_fixture',status:'CANCELED'});
  assert.equal((await b.inspect()).state,'used');
 }finally{await rm(dir,{recursive:true,force:true});}
});
