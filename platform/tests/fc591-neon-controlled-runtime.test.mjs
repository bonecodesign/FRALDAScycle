import test from 'node:test';
import assert from 'node:assert/strict';
import {createControlledHandler,createLeaseTransport} from '../tools/fc591-neon-controlled-runtime.mjs';
const origin='https://example.invalid',url=origin+'/fc-lalamove-v3';
const post=()=>new Request(url,{method:'POST'});
const base={mode:'controlled',key:'pk_test_fixture',secret:'sk_test_fixture'};
test('FC591 reads fresh lease on every request, switches without deployment and fails closed',async()=>{
 let enabled=false,calls=0;
 const transport={gate:async()=>{calls++;if(enabled===null)throw Error('offline');return enabled;},store:async()=>{throw Error('unexpected write');}};
 const a=createControlledHandler({...base,transport}),b=createControlledHandler({...base,transport});
 assert.equal((await a(post())).status,503);
 enabled=true;
 for(const h of [a,b]){const r=await h(post());assert.equal(r.status,200);assert.equal(r.headers.get('x-fc-build'),'FC591');assert.equal(r.headers.get('x-fc-mode'),'active');}
 enabled=false;assert.equal((await b(post())).status,503);
 enabled=null;assert.equal((await a(post())).status,503);
 assert.equal(calls,5);
 const r=await a(new Request(origin+'/health'));assert.equal(r.headers.get('x-fc-mode'),'inactive');
 assert.equal((await a(new Request(origin+'/other'))).status,404);assert.equal(calls,6);
});
test('FC591 refuses static active mode and missing credentials without querying database',async()=>{
 const transport={gate:async()=>{throw Error('not called');},store:async()=>{throw Error('not called');}};
 for(const config of [{...base,mode:'active'},{...base,secret:undefined}]){
  const h=createControlledHandler({...config,transport});
  assert.equal((await h(post())).status,503);
 }
});
test('FC591 fixed SQL checks server clock and lease again at receipt insertion',async()=>{
 const conn='postgresql://fc_webhook_receiver:fixture@ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech/fc_webhook_lab?sslmode=require';
 let enabled=true,state='inserted';const fake='a'.repeat(64);
 const t=createLeaseTransport(conn,async(endpoint,o)=>{
  assert.equal(endpoint,'https://ep-round-hat-be9qj4p4.c-9.us-east-2.aws.neon.tech/sql');
  assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');
  const {query,params}=JSON.parse(o.body);
  assert.match(query,/enabled_until>statement_timestamp\(\)/);
  assert.match(query,/interval '10 minutes'/);
  if(query.startsWith('SELECT EXISTS')){assert.deepEqual(params,[]);return Response.json({rowCount:1,rows:[{enabled}]});}
  assert.match(query,/SELECT \$1,\$2,\$3 FROM permitted ON CONFLICT/);
  assert.deepEqual(params,[fake,fake,fake]);
  return Response.json({rowCount:1,rows:[{state}]});
 });
 assert.equal(await t.gate(),true);enabled=false;assert.equal(await t.gate(),false);
 const row={signedDigest:fake,rawDigest:fake,orderDigest:fake};
 assert.equal(await t.store(row),'inserted');state='duplicate';assert.equal(await t.store(row),'duplicate');
 state='inactive';await assert.rejects(t.store(row));
 assert.throws(()=>createLeaseTransport(conn.replace('fc_webhook_receiver','owner')));
});
