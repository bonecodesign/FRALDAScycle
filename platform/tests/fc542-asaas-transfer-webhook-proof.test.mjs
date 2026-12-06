import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runWebhookTransfer} from '../tools/fc542-asaas-transfer-webhook-proof.mjs';
const key='$aact_hmlg_fixture';
const tr={id:'trf_fixture',externalReference:'fraldacycle-fc542-webhook-transfer-v1',value:1,operationType:'INTERNAL',status:'DONE'};
const hook={name:'FraldaCycle Sandbox Refund',url:'https://urbrtnenrsjvgqjhfhdj.supabase.co/functions/v1/asaas-sandbox-webhook',enabled:true,interrupted:false,events:['TRANSFER_PENDING','TRANSFER_DONE','TRANSFER_FAILED','TRANSFER_CANCELLED','PAYMENT_REFUNDED']};
function fixture({prior=[],hooks=[hook],hasMore=false,postFailure=false,status='DONE',accounts=[{email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wal_fixture'}],balance=10}={}){
  const calls=[]; const reply=x=>new Response(JSON.stringify(x),{status:200});
  return {calls,fetchImpl:async(url,init)=>{
    const u=new URL(url); const path=u.pathname.replace('/v3','');
    assert.equal(u.origin,'https://api-sandbox.asaas.com'); calls.push({method:init.method,path,query:u.search,body:init.body&&JSON.parse(init.body)});
    if(path==='/transfers'&&init.method==='GET')return reply({data:prior,hasMore});
    if(path==='/webhooks')return reply({data:hooks,hasMore:false});
    if(path==='/accounts')return reply({data:accounts,hasMore:false});
    if(path==='/finance/balance')return reply({balance});
    if(path==='/transfers/'&&init.method==='POST'){if(postFailure)throw Error('timeout');return reply(tr);}
    if(path==='/transfers/trf_fixture')return reply({...tr,status});
    throw Error('unexpected');
  }};
}
const first={create:true,runNumber:'1',runAttempt:'1'};
const run=(m,opts={})=>runWebhookTransfer({apiKey:key,fetchImpl:m.fetchImpl,...opts});
test('new proof creates one exact transfer after preflights',async()=>{const m=fixture();const r=await run(m,first);assert.equal(r.ok,true);assert.equal(r.created,true);assert.equal(r.financialTransitionAllowed,false);assert.equal(r.transferIdSha256,createHash('sha256').update(tr.id).digest('hex'));assert.deepEqual(m.calls.filter(c=>c.method==='POST').map(c=>c.body),[{value:1,walletId:'wal_fixture',externalReference:tr.externalReference}]);});
test('subsequent runs or attempts cannot create',async()=>{for(const o of [{runNumber:'2',runAttempt:'1'},{runNumber:'1',runAttempt:'2'},{}]){const m=fixture();assert.equal((await run(m,{create:true,...o})).code,'one_shot_creation_disabled');assert.equal(m.calls.length,0);}});
test('read mode and missing transfer never write',async()=>{const m=fixture();assert.equal((await run(m)).code,'transfer_not_found_readonly');assert.ok(m.calls.every(c=>c.method==='GET'));assert.equal(new URLSearchParams(m.calls[0].query).get('dateCreated[ge]'),'2026-12-05');});
test('existing transfer is never recreated',async()=>{const m=fixture({prior:[tr]});const r=await run(m,first);assert.equal(r.created,false);assert.ok(m.calls.every(c=>c.method==='GET'));});
test('incomplete inventory or duplicate reference blocks creation',async()=>{for(const x of [{hasMore:true},{prior:[tr,tr]}]){const m=fixture(x);assert.equal((await run(m,first)).ok,false);assert.ok(m.calls.every(c=>c.method==='GET'));}});
test('invalid webhook, wallet, balance or key blocks writes',async()=>{for(const x of [{hooks:[]},{hooks:[{...hook,interrupted:true}]},{hooks:[{...hook,events:[]}]},{accounts:[]},{balance:0}]){const m=fixture(x);assert.equal((await run(m,first)).ok,false);assert.ok(m.calls.every(c=>c.method==='GET'));}const m=fixture();assert.equal((await run(m,{...first,apiKey:'production'})).ok,false);assert.equal(m.calls.length,0);});
test('ambiguous POST is never retried',async()=>{const m=fixture({postFailure:true});assert.equal((await run(m,first)).code,'request_outcome_unknown');assert.equal(m.calls.filter(c=>c.method==='POST').length,1);});
test('pending is not terminal; failure is not successful',async()=>{for(const status of ['PENDING','FAILED','CANCELLED','UNKNOWN']){const m=fixture({prior:[tr],status});const r=await run(m);assert.equal(r.ok,status==='PENDING');if(status==='PENDING')assert.equal(r.terminal,false);assert.ok(m.calls.every(c=>c.method==='GET'));}});
