import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeProbe,verifyProbe,cleanupProbe} from '../tools/fc528-seller-custody-probe.mjs';
const name='FC_SELLER_CUSTODY_PROBE',stamp='2026-12-03T16:00:00Z',value='FC528_SYNTHETIC_'+'a'.repeat(64),hash=createHash('sha256').update(value).digest('hex');
function mock(initial=[],options={}){
 let rows=[...initial];const calls=[];
 return {calls,gh:(args,input)=>{
  calls.push({args,input});
  if(args[0]==='api')return JSON.stringify(options.badInventory?[{total_count:10,secrets:rows}]:[{total_count:rows.length,secrets:rows}]);
  assert.equal(args[2],name);assert.deepEqual(args.slice(3),['--repo','bonecodesign/FRALDAScycle','--env','asaas-sandbox']);
  if(args[1]==='set'){assert.equal(input,value);if(options.uncertain)throw Error('github_operation_uncertain');rows.push({name,updated_at:stamp});return '';}
  if(args[1]==='delete'){assert.equal(input,undefined);rows=rows.filter(r=>r.name!==name);return '';}
  throw Error('unexpected');
 }};
}
test('FC528 writes synthetic challenge by stdin and cleans only verified probe',()=>{
 const m=mock(),p=writeProbe(m.gh,()=>value);assert.deepEqual(p,{digest:hash,updatedAt:stamp});assert.equal(verifyProbe(value,p.digest),true);assert.equal(cleanupProbe(m.gh,value,p.digest,p.updatedAt),true);
 assert.deepEqual(m.calls.filter(c=>c.args[0]==='secret').map(c=>c.args[1]),['set','delete']);
 assert.ok(m.calls.every(c=>!c.args.includes(value)));
});
test('FC528 rejects existing probe or final secret without mutation',()=>{
 for(const n of [name,'ASAAS_SANDBOX_SELLER_API_KEY']){const m=mock([{name:n,updated_at:stamp}]);assert.throws(()=>writeProbe(m.gh,()=>value),/target_already_exists/);assert.equal(m.calls.length,1);}
});
test('FC528 rejects incomplete inventory before write',()=>{const m=mock([],{badInventory:true});assert.throws(()=>writeProbe(m.gh,()=>value),/inventory_invalid/);assert.equal(m.calls.length,1);});
test('FC528 invalid fixture never writes',()=>{const m=mock();assert.throws(()=>writeProbe(m.gh,()=> 'actual-credential'),/invalid_fixture/);assert.equal(m.calls.length,1);});
test('FC528 write failure is not retried',()=>{const m=mock([],{uncertain:true});assert.throws(()=>writeProbe(m.gh,()=>value),/github_operation_uncertain/);assert.equal(m.calls.filter(c=>c.args[1]==='set').length,1);});
test('FC528 wrong challenge never deletes',()=>{const m=mock([{name,updated_at:stamp}]);assert.throws(()=>cleanupProbe(m.gh,value,'b'.repeat(64),stamp),/probe_mismatch/);assert.equal(m.calls.length,0);});
test('FC528 changed metadata or absent probe blocks deletion',()=>{for(const rows of [[],[{name,updated_at:'2026-12-03T16:01:00Z'}]]){const m=mock(rows);assert.throws(()=>cleanupProbe(m.gh,value,hash,stamp),/metadata_mismatch/);assert.equal(m.calls.length,1);}});
test('FC528 rejects malformed challenge and digest',()=>{for(const [v,h] of [[undefined,hash],[value,'x'],['actual-key',hash]])assert.throws(()=>verifyProbe(v,h),/probe_mismatch/);});
