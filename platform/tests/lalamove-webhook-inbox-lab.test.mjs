import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createDatabase} from '../database/client.js';
import {nativePostgresTools,withNativeTestPostgres} from '../tools/native-postgres.mjs';
import {createPostgresOrderJournal} from '../tools/lalamove-order-journal-postgres-lab.mjs';
import {ingestLalamoveSandboxWebhook} from '../tools/lalamove-webhook-inbox-lab.mjs';

const key='pk_test_fixture',secret='sk_test_fixture',path='/sandbox/lalamove/webhook',now=1796500000000;
function fixture(orderId='o1',status='COMPLETED'){
 const timestamp=now/1000,data={order:{orderId,status,private:'synthetic-do-not-store'}};
 return {apiKey:key,timestamp,eventId:'e1',eventType:'ORDER_STATUS_CHANGED',eventVersion:'v3',data,
 signature:createHmac('sha256',secret).update([timestamp,'POST',path,'',JSON.stringify(data)].join('\r\n')).digest('hex')};
}
const ingest=(db,event)=>ingestLalamoveSandboxWebhook({db,key,secret,path,now,rawBody:Buffer.from(JSON.stringify(event))});
test('invalid signature does not access storage',async()=>{
 const event=fixture();event.data.order.status='CANCELED';
 const db={query:async()=>{assert.fail('storage must not be called');}};
 assert.deepEqual(await ingest(db,event),{decision:'authentication_rejected',retry:false,shipmentMutationAllowed:false,financialReleaseAllowed:false});
});
test('storage failure remains retryable and never authorizes action',async()=>{
 const db={query:async()=>{throw Error('fixture failure');}};
 assert.deepEqual(await ingest(db,fixture()),{decision:'storage_unavailable',retry:true,shipmentMutationAllowed:false,financialReleaseAllowed:false});
});
const native=await nativePostgresTools();
test('private inbox: concurrent replay, changed envelope, unbound order, restart and minimal role',
 {skip:!native&&!process.env.CI?'PostgreSQL local indisponível':false,timeout:90000},async()=>{
 await withNativeTestPostgres(async databaseUrl=>{
  const db=createDatabase({databaseUrl,databaseSsl:false});
  const peer=createDatabase({databaseUrl,databaseSsl:false});
  try{
   for(const file of ['lalamove-order-journal-lab.sql','lalamove-webhook-inbox-lab.sql'])
    await db.query(await readFile(new URL('../tools/fixtures/'+file,import.meta.url),'utf8'));
   await db.query('CREATE ROLE fc_inbox_writer NOLOGIN; CREATE ROLE fc_inbox_untrusted NOLOGIN');
   await db.query('GRANT USAGE ON SCHEMA fc_lalamove_sandbox_private TO fc_inbox_writer; GRANT SELECT ON fc_lalamove_sandbox_private.bound_order TO fc_inbox_writer; GRANT SELECT,INSERT ON fc_lalamove_sandbox_private.webhook_inbox TO fc_inbox_writer');
   const writer=(pool,event)=>pool.transaction(async client=>{await client.query('SET LOCAL ROLE fc_inbox_writer');return ingest(client,event);});
   const event=fixture();
   assert.equal((await writer(db,event)).decision,'order_not_bound');
   const journal=createPostgresOrderJournal(db);
   await journal.reserve({runId:'r1',quotationId:'q1',requestId:'req1'});
   await journal.bindOrder({requestId:'req1',orderId:'o1'});
   const results=await Promise.all([writer(db,event),writer(peer,event)]);
   assert.deepEqual(results.map(r=>r.decision).sort(),['duplicate','reconciliation_required']);
   assert.ok(results.every(r=>!r.shipmentMutationAllowed&&!r.financialReleaseAllowed));
   const changed={...event,eventId:'e2',eventType:'ORDER_EDITED'};
   assert.equal((await writer(peer,changed)).decision,'unsigned_envelope_changed');
   assert.equal((await writer(peer,fixture('o2'))).decision,'order_not_bound');
   const reopened=createDatabase({databaseUrl,databaseSsl:false});
   try{assert.equal((await writer(reopened,event)).decision,'duplicate');}finally{await reopened.close();}
   const rows=(await db.query('SELECT * FROM fc_lalamove_sandbox_private.webhook_inbox')).rows;
   assert.equal(rows.length,1);assert.equal(rows[0].order_id,'o1');
   assert.deepEqual(Object.keys(rows[0]).sort(),['order_id','raw_digest','received_at','signed_digest']);
   assert.ok(!JSON.stringify(rows).includes('synthetic-do-not-store'));
   for(const [role,statement] of [
     ['fc_inbox_untrusted','SELECT * FROM fc_lalamove_sandbox_private.webhook_inbox'],
     ['fc_inbox_writer','DELETE FROM fc_lalamove_sandbox_private.webhook_inbox'],
     ['fc_inbox_writer',"UPDATE fc_lalamove_sandbox_private.webhook_inbox SET raw_digest=repeat('a',64)"],
     ['fc_inbox_writer','TRUNCATE fc_lalamove_sandbox_private.webhook_inbox'],
     ['fc_inbox_writer','SELECT * FROM fc_lalamove_sandbox_private.intent']
   ])await assert.rejects(db.transaction(async client=>{await client.query('SET LOCAL ROLE '+role);return client.query(statement);}),e=>e.code==='42501');
  }finally{await peer.close();await db.close();}
 });
});
