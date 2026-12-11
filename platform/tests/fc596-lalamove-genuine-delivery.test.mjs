import test from 'node:test';
import assert from 'node:assert/strict';
import {runGenuineDeliveryPOD} from '../tools/fc596-lalamove-genuine-delivery.mjs';
const base={approval:'FC596_DELIVERY_POD_SANDBOX',key:'pk_test_fixture',secret:'sk_test_fixture',phone:'+5531999999999',now:()=>Date.parse('2030-01-01T00:00:00Z'),pause:async()=>{},ready:async()=>true};
function fixture({amount='4.96',fail=false,wrongStop=false,missingPod=false,omitIds=false,wrongCoordinates=false}={}){
 const marks=[],calls=[],seen=[];
 const journal={inspect:async()=>({state:marks.length?'used':'empty'}),reserve:async()=>{marks.push('claim');return {state:'creation_uncertain'};},bindOrder:async()=>{marks.push('bound');return {state:'order_bound'};},recordTerminal:async()=>{marks.push('terminal');return {state:'terminal'};}};
 let i=0;
 const fetchImpl=async(url,o)=>{
  assert.equal(new URL(url).origin,'https://rest.sandbox.lalamove.com');assert.equal(o.redirect,'error');calls.push(o.method);
  if(url.endsWith('/quotations'))return Response.json({data:{quotationId:'q',expiresAt:'2030-01-01T00:05:00Z',serviceType:'LALAGO',priceBreakdown:{currency:'BRL',total:amount},stops:[{stopId:'a'},{stopId:'b'}]}},{status:201});
  if(url.endsWith('/orders')){
   assert.deepEqual(marks,['claim']);const d=JSON.parse(o.body).data;assert.equal(d.isPODEnabled,true);assert.equal(d.sender.phone,base.phone);assert.equal(d.recipients[0].phone,base.phone);
   if(fail)throw Error('timeout');
   return Response.json({data:{orderId:'o'}},{status:201});
  }
  assert.ok(marks.includes('bound'));assert.equal(url,'https://rest.sandbox.lalamove.com/v3/orders/o');assert.equal(o.method,'GET');
  const status=['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED'][Math.min(i++,3)];
  return Response.json({data:{orderId:'o',quotationId:'q',status,stops:[{...(omitIds?{coordinates:{lat:'-19.9319',lng:'-43.9375'}}:{stopId:'a'})},{...(omitIds?{coordinates:{lat:wrongCoordinates?'-19.0000':'-19.9191',lng:'-43.9386'}}:{stopId:wrongStop?'c':'b'}),POD:missingPod?null:{status:'DELIVERED',image:'https://example.invalid/pod',deliveredAt:'2030-01-01T00:01:00Z'}}]}});
 };
 return {journal,fetchImpl,marks,calls,seen,observe:s=>seen.push(s)};
}
test('FC596 one order, observed lifecycle and correlated POD metadata',async()=>{
 const f=fixture(),r=await runGenuineDeliveryPOD({...base,...f});
 assert.equal(r.ok,true);assert.equal(r.podMetadataVerified,true);assert.deepEqual(r.observedStates,['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED']);assert.deepEqual(f.marks,['claim','bound','terminal']);assert.deepEqual(f.calls,['POST','POST','GET','GET','GET','GET']);assert.equal(r.financialReleaseAllowed,false);assert.doesNotMatch(JSON.stringify(r),/example\.invalid|5531|pk_test/);
 assert.equal((await runGenuineDeliveryPOD({...base,...f})).reason,'slot_already_used');
});
test('FC596 rejects unsafe key, contact, approval and quote cap',async()=>{
 for(const patch of [{key:'pk_prod_fixture'},{phone:'00000000000'},{approval:''}]){
  const f=fixture();assert.equal((await runGenuineDeliveryPOD({...base,...f,...patch})).reason,'guard_rejected');assert.equal(f.calls.length,0);
 }
 const f=fixture({amount:'50.01'});assert.equal((await runGenuineDeliveryPOD({...base,...f})).reason,'quote_rejected');assert.deepEqual(f.calls,['POST']);
});
test('FC596 uncertain POST never retries and missing or unrelated POD cannot pass',async()=>{
 const f=fixture({fail:true});assert.equal((await runGenuineDeliveryPOD({...base,...f})).reason,'reconciliation_required');assert.equal((await runGenuineDeliveryPOD({...base,...f})).reason,'slot_already_used');assert.deepEqual(f.calls,['POST','POST']);
 for(const options of [{wrongStop:true},{missingPod:true}]){
  const g=fixture(options),r=await runGenuineDeliveryPOD({...base,...g});assert.equal(r.ok,false);assert.equal(r.podMetadataVerified,false);assert.equal(r.reason,'observation_window_ended_no_retry');assert.deepEqual(g.marks,['claim','bound']);assert.equal(g.calls.filter(x=>x==='POST').length,2);
 }
});

test('FC596 documented GET details without stop IDs require matching ordered coordinates',async()=>{
 const f=fixture({omitIds:true});
 assert.equal((await runGenuineDeliveryPOD({...base,...f})).ok,true);
 const g=fixture({omitIds:true,wrongCoordinates:true});
 assert.equal((await runGenuineDeliveryPOD({...base,...g})).podMetadataVerified,false);
 assert.deepEqual(g.marks,['claim','bound']);
});

test('FC596 requires receiver ready before quotation and again before reservation',async()=>{
 const f=fixture();assert.equal((await runGenuineDeliveryPOD({...base,...f,ready:async()=>false})).reason,'receiver_not_ready');assert.deepEqual(f.calls,[]);
 const g=fixture();let n=0;const r=await runGenuineDeliveryPOD({...base,...g,ready:async()=>++n===1});assert.equal(r.ok,false);assert.deepEqual(g.calls,['POST']);assert.deepEqual(g.marks,[]);
});
test('FC596 logs only keyed order digest for independent receipt reconciliation',async()=>{
 const f=fixture();assert.equal((await runGenuineDeliveryPOD({...base,...f})).ok,true);
 const j=JSON.parse(f.seen.find(s=>s.startsWith('{"phase":"order_bound"')));assert.match(j.orderDigest,/^[a-f0-9]{64}$/);assert.deepEqual(Object.keys(j),['phase','orderDigest']);
});
