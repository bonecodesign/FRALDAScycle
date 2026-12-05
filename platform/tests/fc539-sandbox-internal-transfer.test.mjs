import assert from 'node:assert/strict';
import test from 'node:test';
import { runInternalSandboxTransfer } from '../tools/fc539-sandbox-internal-transfer.mjs';

const key='$aact_hmlg_fixture';
const transfer={id:'trf_fixture',externalReference:'fraldacycle-fc539-internal-transfer-v1',value:1,operationType:'INTERNAL',status:'DONE'};
function fixture({ prior=null, balance=20, accounts=[{email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wal_fixture'}], post=transfer, readback=transfer }={}) {
  const calls=[];
  const reply=value=>new Response(JSON.stringify(value),{status:200});
  return { calls, fetchImpl: async (url, init) => {
    const path=new URL(url).pathname.replace('/v3',''); calls.push({method:init.method,path,body:init.body&&JSON.parse(init.body)});
    if(path==='/finance/balance') return reply({balance});
    if(path==='/accounts') return reply({data:accounts,hasMore:false});
    if(path==='/transfers/trf_fixture') return reply(readback);
    if(path==='/transfers') return reply({data:prior?[prior]:[],hasMore:false});
    if(path==='/transfers/' && init.method==='POST') return reply(post);
    throw Error('unexpected');
  }};
}
test('FC539 read-only never creates a transfer',async()=>{const m=fixture();const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:false});assert.equal(r.code,'transfer_not_found_readonly');assert.ok(m.calls.every(call=>call.method==='GET'));});
test('FC539 creates only one exact internal sandbox transfer and reconciles it',async()=>{const m=fixture();const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:true});assert.deepEqual(r,{ok:true,code:'sandbox_internal_transfer_reconciled',created:true,status:'DONE',terminal:true,financialTransitionAllowed:false});assert.deepEqual(m.calls.filter(call=>call.method==='POST')[0].body,{value:1,walletId:'wal_fixture',externalReference:'fraldacycle-fc539-internal-transfer-v1'});});
test('FC539 existing transfer is read-only',async()=>{const m=fixture({prior:transfer});const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:true});assert.equal(r.ok,true);assert.equal(r.created,false);assert.ok(m.calls.every(call=>call.method==='GET'));});
test('FC539 pending internal transfer is successful non-terminal evidence',async()=>{const pending={...transfer,status:'PENDING'};const m=fixture({prior:pending,readback:pending});const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:false});assert.deepEqual(r,{ok:true,code:'sandbox_internal_transfer_pending',created:false,status:'PENDING',terminal:false,financialTransitionAllowed:false});assert.ok(m.calls.every(call=>call.method==='GET'));});
test('FC539 rejects insufficient balance, ambiguous destination, failed and unknown state',async()=>{for(const options of [{balance:0},{accounts:[]},{prior:{...transfer},readback:{...transfer,status:'FAILED'}},{prior:{...transfer},readback:{...transfer,status:'WHAT'}}]){const m=fixture(options);const r=await runInternalSandboxTransfer({apiKey:key,fetchImpl:m.fetchImpl,allowCreate:true});assert.equal(r.ok,false);assert.ok(m.calls.every(call=>call.method==='GET')||r.code==='transfer_terminal_failure');}});
