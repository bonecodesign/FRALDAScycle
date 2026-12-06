import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDatabase} from '../database/client.js';
import {nativePostgresTools,withNativeTestPostgres} from '../tools/native-postgres.mjs';
import {createPostgresOrderJournal} from '../tools/lalamove-order-journal-postgres-lab.mjs';

const native=await nativePostgresTools();
test('isolated PostgreSQL journal enforces privacy, atomic reservation, restart and terminal identity',
 {skip:!native&&!process.env.CI?'PostgreSQL local indisponível':false,timeout:90_000},async()=>{
 await withNativeTestPostgres(async databaseUrl=>{
  const admin=createDatabase({databaseUrl,databaseSsl:false});
  const peer=createDatabase({databaseUrl,databaseSsl:false});
  try{
   await admin.query(await readFile(new URL('../tools/fixtures/lalamove-order-journal-lab.sql',import.meta.url),'utf8'));
   await admin.query('CREATE ROLE fc_journal_test_writer NOLOGIN; CREATE ROLE fc_journal_test_untrusted NOLOGIN');
   await admin.query('GRANT USAGE ON SCHEMA fc_lalamove_sandbox_private TO fc_journal_test_writer; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA fc_lalamove_sandbox_private TO fc_journal_test_writer');
   const withRole=(db,role,fn)=>db.transaction(async client=>{await client.query('SET LOCAL ROLE '+role);return fn(client);});
   const writer=(db,fn)=>withRole(db,'fc_journal_test_writer',client=>fn(createPostgresOrderJournal(client)));
   await assert.rejects(withRole(admin,'fc_journal_test_untrusted',client=>createPostgresOrderJournal(client).inspect()),e=>e.code==='42501');
   assert.deepEqual(await writer(admin,j=>j.inspect()),{state:'empty'});
   const intent={runId:'run1',quotationId:'q1',requestId:'r1'};
   await assert.rejects(writer(admin,j=>j.reserve({...intent,phone:'fixture'})),/invalid_intent/);
   // An aborted transaction never makes a reservation visible.
   await assert.rejects(writer(admin,async j=>{await j.reserve(intent);throw Error('rollback_fixture');}),/rollback_fixture/);
   assert.deepEqual(await writer(peer,j=>j.inspect()),{state:'empty'});
   const outcomes=await Promise.allSettled([writer(admin,j=>j.reserve(intent)),writer(peer,j=>j.reserve({...intent,requestId:'r2'}))]);
   assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(outcomes.filter(x=>x.status==='rejected'&&x.reason.message==='slot_already_used').length,1);
   // Reconnect with a new pool, representing the next runner; a lost response
   // cannot authorize another reservation.
   const restarted=createDatabase({databaseUrl,databaseSsl:false});
   try{
    const found=await writer(restarted,j=>j.inspect());
    assert.equal(found.state,'creation_uncertain');
    await assert.rejects(writer(restarted,j=>j.reserve({...intent,requestId:'r3'})),/slot_already_used/);
    await assert.rejects(writer(restarted,j=>j.bindOrder({requestId:'wrong',orderId:'o1'})),/binding_rejected/);
    await writer(restarted,j=>j.bindOrder({requestId:found.requestId,orderId:'o1'}));
    await assert.rejects(writer(restarted,j=>j.recordTerminal({orderId:'o2',status:'CANCELED'})),/terminal_rejected/);
    await assert.rejects(writer(restarted,j=>j.recordTerminal({orderId:'o1',status:'ASSIGNING_DRIVER'})),/invalid_terminal/);
    await writer(restarted,j=>j.recordTerminal({orderId:'o1',status:'CANCELED'}));
    assert.equal((await writer(peer,j=>j.inspect())).state,'terminal');
    await assert.rejects(writer(peer,j=>j.reserve({...intent,requestId:'r4'})),/slot_already_used/);
    for(const statement of ['DELETE FROM fc_lalamove_sandbox_private.intent','UPDATE fc_lalamove_sandbox_private.intent SET run_id=\'bad\'','TRUNCATE fc_lalamove_sandbox_private.intent']){
     await assert.rejects(withRole(restarted,'fc_journal_test_writer',client=>client.query(statement)),e=>e.code==='42501');
    }
   }finally{await restarted.close();}
  }finally{await peer.close();await admin.close();}
 });
});
