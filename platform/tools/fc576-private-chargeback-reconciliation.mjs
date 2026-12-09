import {pathToFileURL} from 'node:url';
import {createDatabase} from '../database/client.js';
import {loadConfig} from '../apps/api/config.js';
import {assessSupabaseReadiness} from './supabase-readiness.mjs';
import {HOSTED_TLS_QUERY,evaluateHostedTlsSession} from './hosted-database-tls-probe.mjs';
import {reconcileExistingChargeback} from './fc575-chargeback-readonly-reconciliation.mjs';

const start='2026-12-06T03:00:00Z',end='2026-12-07T03:00:00Z';
export const INBOX_SQL = "SELECT count(*) FILTER (WHERE event_type='PAYMENT_REFUNDED')::int AS \"refundMatches\", count(*) FILTER (WHERE event_type IN ('PAYMENT_CHARGEBACK_REQUESTED','PAYMENT_CHARGEBACK_DISPUTE','PAYMENT_AWAITING_CHARGEBACK_REVERSAL'))::int AS \"disputeMatches\", count(*) FILTER (WHERE event_type='PAYMENT_REFUNDED' AND status='reconciled' AND reconciled_at IS NOT NULL)::int AS \"reconciledRefundMatches\" FROM public.asaas_webhook_inbox WHERE payment_id=$1 AND received_at >= $2::timestamptz AND received_at < $3::timestamptz";

export function createReadOnlyInboxMatcher(db){
 return async paymentId=>{
  if(typeof paymentId!=='string'||!/^pay_[A-Za-z0-9_-]{1,100}$/.test(paymentId))throw Error('invalid_inbox_identity');
  return db.transaction(async client=>{
   // First operation after BEGIN: enforce database-side read-only mode.
   await client.query('SET TRANSACTION READ ONLY');
   await client.query("SET LOCAL statement_timeout = '5s'");
   await client.query("SET LOCAL lock_timeout = '2s'");
   const mode=await client.query('SHOW transaction_read_only');
   if(mode.rows?.length!==1||mode.rows[0].transaction_read_only!=='on')throw Error('readonly_not_confirmed');
   evaluateHostedTlsSession((await client.query(HOSTED_TLS_QUERY)).rows);
   const result=await client.query(INBOX_SQL,[paymentId,start,end]);
   if(result.rows?.length!==1)throw Error('invalid_inbox_aggregate');
   const r=result.rows[0];
   const keys=['refundMatches','disputeMatches','reconciledRefundMatches'];
   if(keys.some(k=>!Number.isSafeInteger(r[k])||r[k]<0)||r.reconciledRefundMatches>r.refundMatches)throw Error('invalid_inbox_aggregate');
   return Object.fromEntries(keys.map(k=>[k,r[k]]));
  });
 };
}

export async function runPrivateReconciliation({env=process.env,createDb=createDatabase,fetchImpl=fetch}={}){
 const reject=code=>({ok:false,stage:'private_configuration',code,financialTransitionAllowed:false});
 if(env.FC576_APPROVAL!=='CONSULTAR_FC522_SANDBOX_READONLY'||env.NODE_ENV==='production'||env.PILOT_BH_ENABLED==='true')return reject('execution_not_authorized');
 if(!/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(env.ASAAS_SANDBOX_API_KEY??''))return reject('sandbox_key_required');
 const readiness=assessSupabaseReadiness(env);
 if(!readiness.enabled||!readiness.ready)return reject('database_configuration_rejected');
 let db;
 try{
  db=createDb(loadConfig(env));
  return await reconcileExistingChargeback({apiKey:env.ASAAS_SANDBOX_API_KEY,fetchImpl,matchInbox:createReadOnlyInboxMatcher(db)});
 }catch{return reject('private_execution_failed');}
 finally{if(db)await db.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const proof=await runPrivateReconciliation();
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
 }catch{
  console.error('FC576_PRIVATE_EXECUTION_FAILED');
  process.exitCode=1;
 }
}
