import {createHmac} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectFC596} from '../tools/fc596-lalamove-pod-readonly.mjs';
const orderId='1234567890123456789',phone='+5531999999999';
const base={expectedDigest:createHmac('sha256','sk_test_fixture').update('fc583-order:'+orderId).digest('hex'),key:'pk_test_fixture',secret:'sk_test_fixture',phone,orderId,now:()=>Date.parse('2026-12-09T23:50:00Z')};
function fixture({status='COMPLETED',pod,wrongIdentity=false}={}){
 let calls=0;
 const fetchImpl=async(url,o)=>{
  calls++;assert.equal(url,'https://rest.sandbox.lalamove.com/v3/orders/'+orderId);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');
  return Response.json({data:{orderId,status,stops:[{name:wrongIdentity?'other':'FC596 TEST SENDER',phone},{name:'FC596 TEST RECIPIENT',phone,POD:pod}]}});
 };
 return {fetchImpl,calls:()=>calls};
}
test('FC581 readonly identifies completed order even when POD is absent',async()=>{
 const f=fixture(),r=await inspectFC596({...base,...f});
 assert.equal(r.ok,true);assert.equal(r.status,'COMPLETED');assert.equal(r.podStatus,'ABSENT');assert.equal(r.podMetadataVerified,false);assert.equal(f.calls(),1);assert.doesNotMatch(JSON.stringify(r),/123456789|5531|pk_test/);
});
test('FC581 POD metadata only passes with completed state and valid image and timestamp',async()=>{
 const pod={status:'DELIVERED',image:'https://example.invalid/private',deliveredAt:'2026-12-09T23:50:00Z'};
 for(const [status,expected] of [['COMPLETED',true],['ASSIGNING_DRIVER',false]]){
  const f=fixture({status,pod}),r=await inspectFC596({...base,...f});assert.equal(r.podMetadataVerified,expected);assert.doesNotMatch(JSON.stringify(r),/example\.invalid/);
 }
 const f=fixture({pod:{status:'PENDING'}});assert.equal((await inspectFC596({...base,...f})).podMetadataVerified,false);
});
test('FC581 rejects other order identity and production keys without leaking data',async()=>{
 const f=fixture({wrongIdentity:true});assert.equal((await inspectFC596({...base,...f})).reason,'identity_unconfirmed');
 const g=fixture();assert.equal((await inspectFC596({...base,...g,key:'pk_prod_fixture'})).reason,'guard_rejected');assert.equal(g.calls(),0);
});

test('FC596 rejects mismatched digest before network',async()=>{const f=fixture();assert.equal((await inspectFC596({...base,...f,expectedDigest:'0'.repeat(64)})).reason,'order_digest_mismatch');assert.equal(f.calls(),0);});
