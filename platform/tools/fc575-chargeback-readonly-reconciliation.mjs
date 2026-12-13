import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';

const origin='https://api-sandbox.asaas.com/v3';
const ref='fraldacycle-fc522-synthetic-card-v1';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const description='FraldaCycle FC522 cartao ficticio exclusivo Sandbox';
const amounts=Object.freeze({CHARGEBACK:-1912,CHARGEBACK_REVERSAL:1912,PAYMENT_REVERSAL:-2000,PAYMENT_FEE_REVERSAL:88});
const fail=code=>{throw Error(code);};
const idOk=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'[A-Za-z0-9_-]{1,100}$').test(v);
const cents=n=>{
 if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>100000000||Math.abs(n*100-Math.round(n*100))>1e-6)fail('invalid_money');
 return Math.round(n*100);
};
const one=l=>{
 if(!l||!Array.isArray(l.data)||l.hasMore!==false||l.data.length!==1)fail('ambiguous_reference');
 return l.data[0];
};

// The optional matcher must be a trusted read-only inbox adapter that
// returns only aggregates. No raw identity, hash or statement is logged.
export async function reconcileExistingChargeback({apiKey,fetchImpl=fetch,matchInbox}={}){
 let stage='authentication';
 const result=(ok,code,extra={})=>({ok,stage,code,...extra,financialTransitionAllowed:false});
 try{
  const auth=await probeAsaasSandbox({apiKey,fetchImpl});
  if(!auth.ok)return result(false,auth.code);
  async function get(path){
   let r;
   try{r=await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/json','user-agent':'FraldaCycle-fc575-sandbox-readonly/1.0',access_token:apiKey}});}
   catch{fail('transport_unavailable');}
   if(!r?.ok)fail('http_'+(Number.isInteger(r?.status)&&r.status>=400&&r.status<=599?r.status:0));
   try{return await r.json();}catch{fail('invalid_response');}
  }
  stage='identity';
  const c=one(await get('/customers?externalReference='+encodeURIComponent(customerRef)+'&limit=2'));
  if(!idOk(c?.id,'cus_')||c.externalReference!==customerRef||c.name!=='FraldaCycle Cliente Teste'||c.notificationDisabled!==true||c.cpfCnpj!=='99991111140')fail('customer_mismatch');
  const p=one(await get('/payments?externalReference='+encodeURIComponent(ref)+'&limit=2'));
  function verifyPayment(v){
   if(!idOk(v?.id,'pay_')||v.id!==p.id||v.customer!==c.id||v.externalReference!==ref||v.description!==description||v.billingType!=='CREDIT_CARD'||cents(v.value)!==2000||v.deleted===true||v.subscription!=null||v.installment!=null)fail('payment_mismatch');
  }
  verifyPayment(p);
  const exact=await get('/payments/'+p.id);verifyPayment(exact);
  stage='refund';
  if(exact.status!=='REFUNDED'||!Array.isArray(exact.refunds)||exact.refunds.length!==1||exact.refunds[0]?.status!=='DONE'||cents(exact.refunds[0]?.value)!==2000)fail('refund_not_proven');
  stage='chargeback';
  const dispute=await get('/payments/'+p.id+'/chargeback');
  // Asaas documents DONE as final chargeback; DISPUTE_LOST is not final.
  // The earlier REJECTED fixture was not a documented chargeback status.
  // Require explicit linkage and reject conflicting identity fields.
  if(!dispute||typeof dispute!=='object'||Array.isArray(dispute))fail('chargeback_invalid_response');
  if(dispute.status!=='DONE'){
   if(['REQUESTED','IN_DISPUTE','DISPUTE_LOST','REVERSED'].includes(dispute.status))fail('chargeback_not_final');
   fail('chargeback_unknown_status');
  }
  if((dispute.payment!==p.id&&dispute.paymentId!==p.id)||(dispute.payment!=null&&dispute.payment!==p.id)||(dispute.paymentId!=null&&dispute.paymentId!==p.id)||dispute.installment!=null)fail('chargeback_identity_not_proven');
  stage='statement';
  const selected=[],seen=new Set();
  let finished=false,unlinkedRelevant=0;
  // Fetch the documented date window, not unsupported payment filters.
  for(let offset=0;offset<1000;offset+=100){
   const page=await get('/financialTransactions?startDate=2026-12-06&finishDate=2026-12-06&order=asc&limit=100&offset='+offset);
   if(!Array.isArray(page?.data)||page.data.length>100||typeof page.hasMore!=='boolean'||(page.hasMore&&page.data.length!==100))fail('statement_incomplete');
   for(const row of page.data){
    if(!row||typeof row.id!=='string'||!row.id||seen.has(row.id)||typeof row.type!=='string')fail('statement_invalid');
    seen.add(row.id);
    if(row.paymentId==null&&Object.hasOwn(amounts,row.type))unlinkedRelevant++;
    if(row.paymentId===p.id)selected.push(row);
   }
   if(!page.hasMore){finished=true;break;}
  }
  if(!finished)fail('statement_incomplete');
  // Only the fixed historical four-line proof. Unknown/extra transactions
  // explicitly linked to this payment require manual interpretation. Rows
  // without paymentId may belong to other operations: the Asaas contract says
  // resource identifiers are present only when available, so they cannot
  // invalidate four rows already linked explicitly to the FC522 payment.
  if(selected.length!==4)fail('statement_linkage_incomplete');
  for(const [type,amount] of Object.entries(amounts)){
   const rows=selected.filter(x=>x.type===type);
   if(rows.length!==1||cents(rows[0].value)!==amount)fail('statement_mismatch');
  }
  const netCents=selected.reduce((sum,x)=>sum+cents(x.value),0);
  if(netCents!==-1912)fail('statement_mismatch');
  stage='inbox';
  if(typeof matchInbox!=='function')return result(false,'inbox_adapter_required',{providerIdentityVerified:true,refundVerified:true,chargebackVerified:true,statementVerified:true,netCents});
  const inbox=await matchInbox(p.id);
  if(inbox?.refundMatches!==1||!Number.isInteger(inbox?.disputeMatches)||inbox.disputeMatches<0||!Number.isInteger(inbox?.reconciledRefundMatches)||inbox.reconciledRefundMatches<0||inbox.reconciledRefundMatches>1)fail('inbox_identity_not_proven');
  return result(true,'readonly_identity_and_statement_verified',{providerIdentityVerified:true,refundVerified:true,chargebackVerified:true,statementVerified:true,netCents,refundInboxIdentityVerified:true,disputeEventObserved:inbox.disputeMatches>0,internalReconciliationObserved:inbox.reconciledRefundMatches===1});
 }catch(e){
  const allowed=/^(http_[0-9]{1,3}|transport_unavailable|invalid_response|ambiguous_reference|customer_mismatch|payment_mismatch|invalid_money|refund_not_proven|chargeback_not_proven|chargeback_invalid_response|chargeback_not_final|chargeback_unknown_status|chargeback_identity_not_proven|statement_incomplete|statement_invalid|statement_linkage_incomplete|statement_mismatch|inbox_identity_not_proven)$/;
  return result(false,allowed.test(e?.message??'')?e.message:'unexpected_failure');
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await reconcileExistingChargeback({apiKey:process.env.ASAAS_SANDBOX_API_KEY});
 console.log(JSON.stringify(result));
 // CLI intentionally cannot claim cross-system proof without private adapter.
 if(!result.ok)process.exitCode=1;
}
