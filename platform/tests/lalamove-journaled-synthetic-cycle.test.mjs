import test from 'node:test';
import assert from 'node:assert/strict';
import {runJournaledSyntheticCycle} from '../tools/lalamove-journaled-synthetic-cycle.mjs';
import {createPostgresOrderJournal} from '../tools/lalamove-order-journal-postgres-lab.mjs';
import {createDatabase} from '../database/client.js';
import {nativePostgresTools,withNativeTestPostgres} from '../tools/native-postgres.mjs';
import {readFile} from 'node:fs/promises';
const now=()=>1700000000000;
const quote=()=>({ok:true,status:201,json:async()=>({data:{quotationId:'q1',serviceType:'LALAGO',expiresAt:new Date(now()+300000).toISOString(),stops:[{stopId:'s1'},{stopId:'s2'}],priceBreakdown:{currency:'BRL',total:'5.12'}}})});
function fakeJournal(){
 let record={state:'empty'};
 return {
  inspect:async()=>({...record}),
  reserve:async intent=>{if(record.state!=='empty')throw Error('used');record={...intent,state:'creation_uncertain'};return record;},
  bindOrder:async binding=>{assert.equal(binding.requestId,record.requestId);record={...record,...binding,state:'order_bound'};return record;},
  recordTerminal:async terminal=>{assert.equal(terminal.orderId,record.orderId);record={...record,...terminal,state:'terminal'};return record;}
 };
}
function mockTransport(journal,{timeout=false,wrongFinal=false}={}){
 const calls=[];let reads=0;
 return {calls,transport:async(url,options)=>{
  calls.push(options.method);
  if(url.endsWith('/quotations'))return quote();
  if(url.endsWith('/orders')){
   const record=await journal.inspect();
   assert.equal(record.state,'creation_uncertain');
   assert.equal(record.requestId,options.headers['request-id']);
   assert.equal(record.quotationId,JSON.parse(options.body).data.quotationId);
   if(timeout)throw Error('timeout');
   return {ok:true,status:201,json:async()=>({data:{orderId:'o1'}})};
  }
  assert.equal((await journal.inspect()).state,'order_bound');
  if(options.method==='DELETE')return {status:204};
  return {status:200,json:async()=>({data:{orderId:'o1',status:++reads===1||wrongFinal?'ASSIGNING_DRIVER':'CANCELED'}})};
 }};
}
test('persist intent before POST and bind before GET; confirm terminal and prevent repeat',async()=>{
 const journal=fakeJournal(),mock=mockTransport(journal);
 const result=await runJournaledSyntheticCycle({journal,runId:'r1',now,transport:mock.transport});
 assert.equal(result.ok,true);
 assert.equal(result.journalState,'terminal');
 assert.deepEqual(mock.calls,['POST','POST','GET','DELETE','GET']);
 assert.equal((await runJournaledSyntheticCycle({journal,runId:'r2',now,transport:mock.transport})).reason,'slot_already_used');
 assert.equal(mock.calls.length,5);
});
test('reservation failure never sends order POST, including unknown commit outcome',async()=>{
 const journal=fakeJournal(),reserve=journal.reserve;
 journal.reserve=async intent=>{await reserve(intent);throw Error('lost_commit_response');};
 const mock=mockTransport(journal);
 const result=await runJournaledSyntheticCycle({journal,runId:'r1',now,transport:mock.transport});
 assert.equal(result.reason,'reservation_unconfirmed_no_send');
 assert.deepEqual(mock.calls,['POST']);
 assert.equal((await journal.inspect()).state,'creation_uncertain');
});
test('timeout leaves durable reservation and blocks a subsequent invocation',async()=>{
 const journal=fakeJournal(),mock=mockTransport(journal,{timeout:true});
 assert.equal((await runJournaledSyntheticCycle({journal,runId:'r1',now,transport:mock.transport})).reason,'reconciliation_required');
 assert.equal((await runJournaledSyntheticCycle({journal,runId:'r2',now,transport:mock.transport})).reason,'slot_already_used');
 assert.deepEqual(mock.calls,['POST','POST']);
});
test('unconfirmed final status never records terminal',async()=>{
 const journal=fakeJournal(),mock=mockTransport(journal,{wrongFinal:true});
 assert.equal((await runJournaledSyntheticCycle({journal,runId:'r1',now,transport:mock.transport})).ok,false);
 assert.equal((await journal.inspect()).state,'order_bound');
});
const native=await nativePostgresTools();
test('PostgreSQL committed journal prevents a second synthetic order after reconnect',
 {skip:!native&&!process.env.CI?'PostgreSQL local indisponível':false,timeout:90000},async()=>{
 await withNativeTestPostgres(async databaseUrl=>{
  const db=createDatabase({databaseUrl,databaseSsl:false});
  try{
   await db.query(await readFile(new URL('../tools/fixtures/lalamove-order-journal-lab.sql',import.meta.url),'utf8'));
   const journal=createPostgresOrderJournal(db),mock=mockTransport(journal,{timeout:true});
   assert.equal((await runJournaledSyntheticCycle({journal,runId:'r1',now,transport:mock.transport})).reason,'reconciliation_required');
   const peer=createDatabase({databaseUrl,databaseSsl:false});
   try{
    const reopened=createPostgresOrderJournal(peer);
    assert.equal((await reopened.inspect()).state,'creation_uncertain');
    assert.equal((await runJournaledSyntheticCycle({journal:reopened,runId:'r2',now,transport:mock.transport})).reason,'slot_already_used');
    assert.deepEqual(mock.calls,['POST','POST']);
   }finally{await peer.close();}
  }finally{await db.close();}
 });
});
