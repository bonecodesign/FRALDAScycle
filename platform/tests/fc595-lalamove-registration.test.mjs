import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {registerWebhook} from '../tools/fc595-lalamove-registration.mjs';
const api='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const target='https://rest.sandbox.lalamove.com/v3/webhook';
const token='synthetic-neon-token-fixture',key='pk_test_fixture',secret='sk_test_fixture';
function fixture({initial=16,mixed=false,patchStatus=200,wrongUrl=false,patchThrows=false}={}){
 let id=initial,clock=1700000000000,elapsed=0,env,patches=0,reports=[];
 const fetchImpl=async(url,o)=>{
  assert.equal(o.redirect,'error');
  if(url===api){assert.equal(o.headers.authorization,'Bearer '+token);const d={id,status:'completed'};return Response.json({function:{slug:'lalamovewebhook',invocation_url:origin+'/',active_deployment:d,current_deployment:d}});}
  if(url===api+'/deployments'){assert.equal(o.method,'POST');env=JSON.parse(o.body.get('environment'));assert.deepEqual(env,{FC_WEBHOOK_MODE:'controlled',LALAMOVE_SANDBOX_API_KEY:key,LALAMOVE_SANDBOX_API_SECRET:secret});id++;return Response.json({deployment:{id,status:'completed'}},{status:201});}
  if(url===target){
   patches++;assert.equal(o.method,'PATCH');assert.equal(o.headers.market,'BR');assert.ok(o.headers['request-id']);
   assert.deepEqual(JSON.parse(o.body),{data:{url:origin+'/fc-lalamove-v3'}});
   const sig=createHmac('sha256',secret).update([String(clock),'PATCH','/v3/webhook','',o.body].join('\r\n')).digest('hex');
   assert.equal(o.headers.authorization,'hmac '+key+':'+clock+':'+sig);
   if(patchThrows)throw Error('fixture timeout');
   return Response.json({data:{url:wrongUrl?'https://example.invalid':origin+'/fc-lalamove-v3'}},{status:patchStatus});
  }
  assert.ok(url.startsWith(origin+'/'));assert.equal(o.headers?.authorization,undefined);assert.equal(o.body,undefined);
  const active=!!env&&elapsed>=120000&&elapsed<150000&&!(mixed&&o.method==='GET');
  const headers={'x-fc-build':'FC591','x-fc-mode':active?'active':'inactive'};
  if(o.method==='GET')return Response.json({reason:active?'configured_not_external_proof':'inactive'},{headers});
  return Response.json({reason:active?'connection_check':'sandbox_inactive'},{status:active?200:503,headers});
 };
 return {token,key,secret,fetchImpl,pause:async n=>{clock+=n;elapsed+=n;},now:()=>clock,observe:o=>reports.push(o),reports,get patches(){return patches;}};
}
test('FC595 registers only once on Sandbox after four active pairs and observes expiry',async()=>{
 const f=fixture(),r=await registerWebhook(f);
 assert.equal(r.ok,true);assert.equal(r.deployment,17);assert.equal(r.registrationAttempted,true);assert.equal(f.patches,1);
 assert.deepEqual(f.reports.filter(x=>x.phase==='readiness').map(x=>x.consecutive),[1,2,3,4]);
 for(const v of [token,key,secret])assert.ok(!JSON.stringify(f.reports).includes(v));
});
test('FC595 blocks registration for mixed runtime, unexpected deployment or non-Sandbox credentials',async()=>{
 for(const f of [fixture({mixed:true}),fixture({initial:15}),{...fixture(),key:'pk_live_fixture'}]){
  const r=await registerWebhook(f);assert.equal(r.ok,false);assert.equal(r.registrationAttempted,false);assert.equal(f.patches,0);
 }
});
test('FC595 ambiguous or rejected PATCH is never retried',async()=>{
 for(const options of [{patchStatus:422},{wrongUrl:true},{patchThrows:true}]){
  const f=fixture(options),r=await registerWebhook(f);assert.equal(r.ok,false);assert.equal(r.registrationAttempted,true);assert.equal(f.patches,1);
 }
});
