import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {proveReceipt} from '../tools/fc594-neon-settled-receipt.mjs';
const api='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const token='synthetic-neon-token-fixture';
function fixture({initial=14,failReceipt=false,neverActive=false,wrongBuild=false,mixed=false}={}){
 let id=initial,clock=1700000000000,elapsed=0,env,posted=[],reports=[],writes=new Set();
 const fetchImpl=async(url,o)=>{
  assert.equal(o.redirect,'error');
  if(url===api){assert.equal(o.headers.authorization,'Bearer '+token);const d={id,status:'completed'};return Response.json({function:{slug:'lalamovewebhook',invocation_url:origin+'/',active_deployment:d,current_deployment:d}});}
  if(url===api+'/deployments'){assert.equal(o.method,'POST');env=JSON.parse(o.body.get('environment'));assert.equal(env.FC_WEBHOOK_MODE,'controlled');id++;return Response.json({deployment:{id,status:'completed'}},{status:201});}
  assert.ok(url.startsWith(origin+'/'));assert.equal(o.headers?.authorization,undefined);
  const active=!!env&&!neverActive&&elapsed>=120000&&elapsed<150000&&!(mixed&&o.method==='GET');
  const headers={'x-fc-build':wrongBuild?'FC589':'FC591','x-fc-mode':active?'active':'inactive'};
  if(o.method==='GET')return Response.json({reason:active?'configured_not_external_proof':'inactive'},{headers});
  if(!active)return Response.json({reason:'sandbox_inactive'},{status:503,headers});
  if(!o.body)return Response.json({reason:'connection_check'},{headers});
  posted.push(o.body);const e=JSON.parse(o.body);
  const signed=[String(e.timestamp),'POST','/fc-lalamove-v3','',JSON.stringify(e.data)].join('\r\n');
  const signature=createHmac('sha256',env.LALAMOVE_SANDBOX_API_SECRET).update(signed).digest('hex');
  if(e.apiKey!==env.LALAMOVE_SANDBOX_API_KEY||e.signature!==signature)return Response.json({reason:'authentication_rejected'},{status:401,headers});
  if(failReceipt)return Response.json({reason:'retry_required'},{status:503,headers});
  writes.add(createHash('sha256').update(signed).digest('hex'));
  return Response.json({reason:'received_for_reconciliation'},{headers});
 };
 return {token,fetchImpl,pause:async n=>{clock+=n;elapsed+=n;},now:()=>clock,observe:o=>reports.push(o),posted,reports,writes,get env(){return env;}};
}
test('FC594 signs one synthetic event, rejects tamper, replays exact body and observes expiry',async()=>{
 const f=fixture();const r=await proveReceipt(f);
 assert.equal(r.ok,true);assert.equal(r.deployment,15);assert.equal(r.registrationAttempted,false);
 assert.equal(f.posted.length,3);assert.equal(f.posted[1],f.posted[2]);assert.equal(f.writes.size,1);
 const proof=f.reports.find(o=>o.phase==='receipt_digest');
 assert.ok(f.writes.has(proof.signedDigest));assert.equal(proof.rawDigest,createHash('sha256').update(f.posted[1]).digest('hex'));
 for(const v of [token,f.env.LALAMOVE_SANDBOX_API_KEY,f.env.LALAMOVE_SANDBOX_API_SECRET])assert.ok(!JSON.stringify(f.reports).includes(v));
});
test('FC594 fails closed for wrong deployment or build before transfer',async()=>{
 for(const f of [fixture({initial:9}),fixture({wrongBuild:true})]){const r=await proveReceipt(f);assert.equal(r.attempted,false);assert.equal(r.ok,false);assert.equal(f.env,undefined);}
});
test('FC594 no retry on failed persistence or unobserved lease',async()=>{
 const a=fixture({failReceipt:true});assert.equal((await proveReceipt(a)).reason,'receipt_not_acknowledged');assert.equal(a.posted.length,2);assert.equal(a.writes.size,0);
 const b=fixture({neverActive:true});assert.equal((await proveReceipt(b)).reason,'stable_lease_not_observed');assert.equal(b.posted.length,0);
});

test('FC594 waits for four active pairs and never submits a signed body on mixed runtime',async()=>{
 const f=fixture({mixed:true}),r=await proveReceipt(f);
 assert.equal(r.reason,'stable_lease_not_observed');assert.equal(f.posted.length,0);assert.equal(f.writes.size,0);
 const g=fixture();assert.equal((await proveReceipt(g)).ok,true);
 assert.deepEqual(g.reports.filter(x=>x.phase==='readiness').map(x=>x.consecutive),[1,2,3,4]);
});
