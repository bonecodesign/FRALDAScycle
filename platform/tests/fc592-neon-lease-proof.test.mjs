import test from 'node:test';
import assert from 'node:assert/strict';
import {proveLease} from '../tools/fc592-neon-lease-proof.mjs';
function fixture(modeAt,{build='FC591'}={}){
 let time=0;const logs=[];
 const fetchImpl=async(url,o)=>{
  assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');assert.equal(o.body,undefined);assert.equal(o.headers,undefined);
  assert.ok(url.startsWith('https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech/'));
  const mode=modeAt(time,o.method),active=mode==='active',get=o.method==='GET';
  return Response.json({reason:active?(get?'configured_not_external_proof':'connection_check'):(get?'inactive':'sandbox_inactive')},{status:get||active?200:503,headers:{'x-fc-build':build,'x-fc-mode':mode}});
 };
 return {fetchImpl,pause:async n=>{time+=n;},now:()=>time,waitMs:15000,expiryMs:18000,observe:o=>logs.push(o),logs};
}
test('FC592 proves four active pairs and three inactive pairs after expiry',async()=>{
 const f=fixture(t=>t>=3000&&t<11000?'active':'inactive');
 const r=await proveLease(f);
 assert.equal(r.ok,true);assert.equal(r.activePairs,4);assert.equal(r.registrationAttempted,false);
 assert.equal(f.logs.filter(l=>l.phase==='active_consistency').length,6);
});
test('FC592 refuses wrong version and never treats no observed activation as proof',async()=>{
 assert.equal((await proveLease(fixture(()=> 'inactive',{build:'FC589'}))).reason,'closed_preflight_failed');
 assert.equal((await proveLease(fixture(()=> 'inactive'))).reason,'lease_not_observed');
});
test('FC592 rejects unstable active transition and reopening after expiry',async()=>{
 assert.equal((await proveLease(fixture((t,m)=>t<3000?'inactive':t===3000?'active':m==='GET'?'active':'inactive'))).reason,'active_consistency_failed');
 assert.equal((await proveLease(fixture(t=>t>=3000&&(t<8000||t>=12000)?'active':'inactive'))).reason,'reopened_after_close');
});
