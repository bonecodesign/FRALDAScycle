import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createOrderJournal } from '../tools/lalamove-order-journal.mjs';

const intent={runId:'run-1',quotationId:'q1',requestId:'req1'};
function fixture(t){
  const directory=mkdtempSync(join(tmpdir(),'fc-order-journal-'));
  chmodSync(directory,0o700);
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  return directory;
}
test('restart after uncertain creation never releases the slot',t=>{
  const dir=fixture(t);
  createOrderJournal(dir).reserve(intent);
  const journal=createOrderJournal(dir);
  assert.equal(journal.inspect().state,'creation_uncertain');
  assert.deepEqual(journal.inspect().intent,intent);
  assert.throws(()=>journal.reserve({...intent,requestId:'req2'}),/slot_already_used/);
  assert.equal(statSync(join(dir,'intent.json')).mode & 0o777,0o600);
});
test('matching order and terminal evidence only; no automatic reuse',t=>{
  const dir=fixture(t); const journal=createOrderJournal(dir);
  journal.reserve(intent);
  assert.throws(()=>journal.bindOrder({requestId:'other',orderId:'o1'}),/binding_rejected/);
  journal.bindOrder({requestId:'req1',orderId:'o1'});
  assert.throws(()=>journal.recordTerminal({orderId:'o2',status:'CANCELED'}),/terminal_rejected/);
  assert.throws(()=>journal.recordTerminal({orderId:'o1',status:'ASSIGNING_DRIVER'}),/terminal_rejected/);
  journal.recordTerminal({orderId:'o1',status:'CANCELED'});
  const reopened=createOrderJournal(dir);
  assert.equal(reopened.inspect().state,'terminal');
  assert.throws(()=>reopened.reserve(intent),/slot_already_used/);
});
test('partial, corrupted or orphan records block further attempts',t=>{
  const dir=fixture(t);const journal=createOrderJournal(dir);
  writeFileSync(join(dir,'intent.json'),'{',{mode:0o600});
  assert.throws(()=>journal.reserve(intent),/journal_unreadable/);
  rmSync(join(dir,'intent.json'));
  writeFileSync(join(dir,'order.json'),JSON.stringify({requestId:'req1',orderId:'o1'}),{mode:0o600});
  assert.throws(()=>journal.inspect(),/journal_inconsistent/);
});
test('rejects additional fields, unsafe IDs and non-private directory',t=>{
  const dir=fixture(t);const journal=createOrderJournal(dir);
  assert.throws(()=>journal.reserve({...intent,phone:'synthetic'}),/invalid_intent/);
  assert.throws(()=>journal.reserve({...intent,requestId:'../bad'}),/invalid_intent/);
  assert.equal(journal.inspect().state,'empty');
  chmodSync(dir,0o755);
  assert.throws(()=>createOrderJournal(dir),/private_directory_required/);
});
test('two independent processes cannot both reserve the same directory',async t=>{
  const dir=fixture(t);
  const moduleURL=new URL('../tools/lalamove-order-journal.mjs',import.meta.url).href;
  const code=`import {createOrderJournal} from ${JSON.stringify(moduleURL)}; try {createOrderJournal(process.argv[1]).reserve({runId:'run',quotationId:'q',requestId:process.argv[2]}); process.exitCode=0;} catch {process.exitCode=1;}`;
  const attempt=id=>new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['--input-type=module','-e',code,dir,id],{stdio:'ignore'});
    child.once('error',reject);child.once('exit',resolve);
  });
  const outcomes=await Promise.all([attempt('r1'),attempt('r2')]);
  assert.deepEqual(outcomes.sort(),[0,1]);
  assert.equal(createOrderJournal(dir).inspect().state,'creation_uncertain');
});
