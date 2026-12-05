import assert from 'node:assert/strict';
import test from 'node:test';
import { runInternalSandboxTransfer } from '../tools/fc539-sandbox-internal-transfer.mjs';

const key='$aact_hmlg_fixture';
const transfer={id:'trf_fixture',externalReference:'fraldacycle-fc539-internal-transfer-v1',value:1,operationType:'INTERNAL',status:'DONE'};
function fixture({ prior=null, balance=20, accounts=[{email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wal_fixture'}], post=transfer, readback=transfer }={}) {
  const calls=[];
  const reply=value=>new Response(JSON.stringify(value),{status:200});
  return { calls, fetchImpl: async (url, init) => {
    const path=new URL(url).pathname.replace('/v3',''); calls.push({method:init.method,path,query:new URL(url).search,body:init.body&&JSON.parse(init.body)});
    if(path==='/finance/balance') return reply({balance});
    if(path==='/accounts') return reply({data:accounts,hasMore:false});
    if(path==='/transfers/trf_fixture') return reply(readback);
    if(path==='/transfers') return reply({data:prior?[prior]:[],hasMore:false});
    if(path==='/transfers/' && init.method==='POST') return reply(post);
    throw Error('unexpected');
  }};
}
test('FC539 read-only never creates a transfer',async()=>{const m=fixture();const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:false});assert.equal(r.code,'transfer_not_found_readonly');assert.ok(m.calls.every(call=>call.method==='GET'));});
test('FC539 existing transfer is read-only',async()=>{const m=fixture({prior:transfer});const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:false});assert.equal(r.ok,true);assert.equal(r.created,false);assert.ok(m.calls.every(call=>call.method==='GET'));});
test('FC539 pending internal transfer is successful non-terminal evidence',async()=>{const pending={...transfer,status:'PENDING'};const m=fixture({prior:pending,readback:pending});const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:false});assert.deepEqual(r,{ok:true,code:'sandbox_internal_transfer_pending',created:false,status:'PENDING',terminal:false,financialTransitionAllowed:false});assert.ok(m.calls.every(call=>call.method==='GET'));});

test('FC541 refuses legacy create mode before any network call',async()=>{const m=fixture();const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:true});assert.equal(r.code,'completed_transfer_creation_disabled');assert.equal(m.calls.length,0);});
test('FC541 uses historical date, not execution date',async()=>{const m=fixture({prior:transfer});const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,now:new Date('2027-01-01')});assert.equal(r.ok,true);assert.equal(new URLSearchParams(m.calls[0].query).get('dateCreated[ge]'),'2026-12-05');assert.equal(new URLSearchParams(m.calls[0].query).get('dateCreated[le]'),'2026-12-05');assert.ok(m.calls.every(c=>c.method==='GET'));});
test('FC541 rejects terminal failure and unknown status without writes',async()=>{for(const status of ['FAILED','CANCELLED','WHAT']){const m=fixture({prior:transfer,readback:{...transfer,status}});const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl});assert.equal(r.ok,false);assert.ok(m.calls.every(c=>c.method==='GET'));}});
