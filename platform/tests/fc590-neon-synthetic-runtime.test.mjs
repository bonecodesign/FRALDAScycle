import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticRuntime} from '../tools/fc590-neon-synthetic-runtime.mjs';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const api='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const token='synthetic-neon-token-fixture';
function fixture({postMismatch=false,initial=7,uncertain=false}={}){
 let id=initial,mode='inactive';const deployments=[],reports=[],requests=[];
 const fetchImpl=async(url,o)=>{
  requests.push([url,o.method]);assert.equal(o.redirect,'error');
  if(url===api){
   assert.equal(o.headers.authorization,'Bearer '+token);
   const d={id,status:'completed'};
   return Response.json({function:{slug:'lalamovewebhook',invocation_url:origin+'/',active_deployment:d,current_deployment:d}});
  }
  if(url===api+'/deployments'){
   assert.equal(o.method,'POST');const env=JSON.parse(o.body.get('environment'));deployments.push(env);mode=env.FC_WEBHOOK_MODE;id++;
   if(uncertain&&id===8)throw Error('uncertain');
   return Response.json({deployment:{id,status:'completed'}},{status:201});
  }
  assert.ok(url.startsWith(origin+'/'));assert.equal(o.headers?.authorization,undefined);
  const actual=postMismatch&&mode==='active'&&o.method==='POST'?'inactive':mode;
  const headers={'x-fc-build':'FC589','x-fc-mode':actual};
  if(o.method==='GET')return Response.json({reason:actual==='active'?'configured_not_external_proof':'inactive'},{headers});
  const status=actual==='inactive'?503:o.body?401:200;
  return Response.json({reason:actual==='inactive'?'sandbox_inactive':o.body?'authentication_rejected':'connection_check'},{status,headers});
 };
 return {fetchImpl,deployments,reports,requests,observe:s=>reports.push(s)};
}
const base={token,pause:async()=>{}};
test('FC590 probes active runtime with synthetic keys and restores inactive',async()=>{
 const f=fixture(),r=await syntheticRuntime({...base,...f});
 assert.equal(r.ok,true);assert.equal(r.cleanup,'confirmed');assert.equal(f.deployments.length,2);
 assert.match(f.deployments[0].LALAMOVE_SANDBOX_API_KEY,/^pk_test[a-f0-9]{64}$/);
 assert.match(f.deployments[0].LALAMOVE_SANDBOX_API_SECRET,/^sk_test[a-f0-9]{64}$/);
 assert.deepEqual(f.deployments[1],{FC_WEBHOOK_MODE:'inactive',LALAMOVE_SANDBOX_API_KEY:'',LALAMOVE_SANDBOX_API_SECRET:''});
 assert.ok(f.requests.every(([url])=>url.startsWith(origin)||url.startsWith(api)));
 for(const v of [token,...Object.values(f.deployments[0]).filter(x=>x.startsWith('pk_test')||x.startsWith('sk_test'))])assert.ok(!JSON.stringify(f.reports).includes(v));
});
test('FC590 divergent POST fails test and still restores inactive',async()=>{
 const f=fixture({postMismatch:true}),r=await syntheticRuntime({...base,...f});
 assert.equal(r.ok,false);assert.equal(r.cleanup,'confirmed');assert.equal(f.deployments.length,2);
});
test('FC590 wrong deployment blocks mutations; uncertain deployment requires inspection',async()=>{
 const a=fixture({initial:9});assert.equal((await syntheticRuntime({...base,...a})).cleanup,'not_needed');assert.equal(a.deployments.length,0);
 const b=fixture({uncertain:true});const r=await syntheticRuntime({...base,...b});
 assert.equal(r.ok,false);assert.equal(r.cleanup,'requires_inspection');assert.equal(b.deployments.length,1);
});
