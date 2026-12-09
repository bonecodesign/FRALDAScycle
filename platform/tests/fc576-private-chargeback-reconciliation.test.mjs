import assert from 'node:assert/strict';
import test from 'node:test';
import {createReadOnlyInboxMatcher,runPrivateReconciliation,INBOX_SQL} from '../tools/fc576-private-chargeback-reconciliation.mjs';
import {HOSTED_TLS_QUERY} from '../tools/hosted-database-tls-probe.mjs';

const tls={database_name:'postgres',server_ssl:'on',tls_active:true,tls_version:'TLSv1.3',cipher_bits:256};
const aggregate={refundMatches:1,disputeMatches:0,reconciledRefundMatches:0};
function fixture({mode='on',session=tls,rows=[aggregate]}={}){
 const calls=[];
 const db={async transaction(op){return op({async query(sql,params){
  calls.push({sql,params});
  if(sql==='SHOW transaction_read_only')return {rows:[{transaction_read_only:mode}]};
  if(sql===HOSTED_TLS_QUERY)return {rows:[session]};
  if(sql===INBOX_SQL)return {rows};
  return {rows:[]};
 }});}};
 return {calls,db};
}
test('FC576 matches a single identity inside database-enforced read-only TLS transaction',async()=>{
 const f=fixture({rows:[{...aggregate,unexpected:'must not leak'}]});
 const r=await createReadOnlyInboxMatcher(f.db)('pay_fixture');
 assert.deepEqual(r,aggregate);
 assert.deepEqual(f.calls.map(c=>c.sql),['SET TRANSACTION READ ONLY',"SET LOCAL statement_timeout = '5s'","SET LOCAL lock_timeout = '2s'",'SHOW transaction_read_only',HOSTED_TLS_QUERY,INBOX_SQL]);
 assert.deepEqual(f.calls.at(-1).params,['pay_fixture','2026-12-06T03:00:00Z','2026-12-07T03:00:00Z']);
 assert.doesNotMatch(INBOX_SQL,/pay_fixture|SELECT\s+\*/);
});
test('FC576 blocks invalid identity before transaction and non-readonly or non-TLS session before inbox',async()=>{
 const f=fixture();
 await assert.rejects(createReadOnlyInboxMatcher(f.db)("pay_x';DROP TABLE x;"),/invalid_inbox_identity/);
 assert.equal(f.calls.length,0);
 for(const opts of [{mode:'off'},{session:{...tls,tls_active:false}}]){
  const f=fixture(opts);
  await assert.rejects(createReadOnlyInboxMatcher(f.db)('pay_fixture'));
  assert.ok(!f.calls.some(c=>c.sql===INBOX_SQL));
 }
});
test('FC576 refuses malformed aggregate counts',async()=>{
 for(const rows of [[],[aggregate,aggregate],[{...aggregate,refundMatches:'1'}],[{...aggregate,disputeMatches:-1}],[{...aggregate,reconciledRefundMatches:2}]]){
  await assert.rejects(createReadOnlyInboxMatcher(fixture({rows}).db)('pay_fixture'),/invalid_inbox_aggregate/);
 }
});
const base={FC576_APPROVAL:'CONSULTAR_FC522_SANDBOX_READONLY',ASAAS_SANDBOX_API_KEY:'$aact_hmlg_SYNTHETIC_FIXTURE',NODE_ENV:'test',SUPABASE_INFRASTRUCTURE_ENABLED:'true',DATABASE_SSL:'true',DATABASE_SSL_CA:'-----BEGIN CERTIFICATE-----\nsynthetic-only\n-----END CERTIFICATE-----',DATABASE_URL:'postgresql://postgres:synthetic@db.urbrtnenrsjvgqjhfhdj.supabase.co:5432/postgres'};
test('FC576 refuses missing explicit approval, production, pilot, non-Sandbox key and wrong DB config before external calls',async()=>{
 for(const patch of [{FC576_APPROVAL:''},{NODE_ENV:'production'},{PILOT_BH_ENABLED:'true'},{ASAAS_SANDBOX_API_KEY:'$aact_prod_TEST'},{DATABASE_SSL:'false'},{DATABASE_URL:'postgresql://postgres:synthetic@db.other.supabase.co:5432/postgres'}]){
  const r=await runPrivateReconciliation({env:{...base,...patch},createDb:()=>assert.fail('unexpected DB'),fetchImpl:()=>assert.fail('unexpected API')});
  assert.equal(r.ok,false);
  assert.equal(r.financialTransitionAllowed,false);
 }
});
test('FC576 closes database on failed provider probe without reading inbox',async()=>{
 let closed=0;
 const r=await runPrivateReconciliation({env:base,createDb:()=>({transaction:()=>assert.fail('unexpected DB query'),close:async()=>{closed++;}}),fetchImpl:async()=>new Response('',{status:401})});
 assert.equal(r.ok,false);
 assert.equal(closed,1);
 assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC_FIXTURE|postgresql/);
});
