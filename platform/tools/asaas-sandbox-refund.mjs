import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';
import {reconcileAsaasPayment} from '../packages/contracts/asaas-payment-reconciliation.js';

const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const paymentRef='fraldacycle-fc492-synthetic-pix-v1';
const reason='FraldaCycle FC498 estorno integral ficticio';
const amountCents=2000;
const idOk=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_-]{1,100}$').test(id);
const fail=code=>{throw Error(code);};
const query=ref=>'?externalReference='+encodeURIComponent(ref)+'&limit=2';
const empty=value=>value==null||(Array.isArray(value)&&value.length===0);

export async function runSandboxRefund({apiKey,fetchImpl=fetch,allowRefund=false,recoveryMode='off',now=new Date()}={}){
  let stage='authentication';
  const recovery={fundingReceivedCents:0};
  const withRecovery=proof=>recoveryMode==='off'?proof:{...proof,recovery:{...recovery}};
  try{
    if(!['off','read','fund'].includes(recoveryMode)||recoveryMode==='read'&&allowRefund||recoveryMode==='fund'&&!allowRefund)fail('invalid_recovery_mode');
    const auth=await probeAsaasSandbox({apiKey,fetchImpl});
    if(!auth.ok)return {ok:false,stage,code:auth.code};
    async function request(method,path,body){
      let response;
      try{
        response=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),
          headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-sandbox-refund/1.0',access_token:apiKey},
          ...(body===undefined?{}:{body:JSON.stringify(body)})});
      }catch{fail('request_outcome_unknown');}
      if(!response?.ok)fail('http_'+(Number.isInteger(response?.status)&&response.status>=400&&response.status<=599?response.status:0));
      try{return await response.json();}catch{fail('invalid_response');}
    }
    function one(list){
      if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length!==1)fail('original_reference_not_unique');
      return list.data[0];
    }
    stage='customer_lookup';
    const customer=one(await request('GET','/customers'+query(customerRef)));
    if(!idOk(customer.id,'cus_')||customer.externalReference!==customerRef||customer.name!=='FraldaCycle Cliente Teste'||customer.notificationDisabled!==true)fail('customer_mismatch');
    stage='payment_lookup';
    const found=one(await request('GET','/payments'+query(paymentRef)));
    const id=found.id;
    function checkPayment(p){
      if(!p||!idOk(id,'pay_')||p.id!==id||p.customer!==customer.id||p.externalReference!==paymentRef||p.billingType!=='PIX'||p.value!==20||p.deleted===true||!empty(p.split))fail('payment_mismatch');
    }
    checkPayment(found);
    const path='/payments/'+id;
    stage='payment_readback';
    let p=await request('GET',path);
    checkPayment(p);
    function refundState(payment){
      const refunds=payment.refunds;
      if(empty(refunds))return 'none';
      if(!Array.isArray(refunds)||refunds.length!==1)fail('unexpected_refund_history');
      const r=refunds[0];
      if(!r||r.value!==20||r.description!==reason||!empty(r.refundedSplits)||!['PENDING','DONE'].includes(r.status))fail('unexpected_refund_history');
      return r.status;
    }
    let state=refundState(p);
    if(state==='none'){
      if(p.status!=='RECEIVED')fail('payment_not_refundable');
      if(recoveryMode==='off'&&!allowRefund)fail('refund_not_found_readonly');
      if(recoveryMode!=='off'){
        const fundingRef='fraldacycle-fc501-synthetic-balance-v1';
        const fundingDescription='FraldaCycle FC501 saldo ficticio exclusivo Sandbox';
        const fundingValue=100;
        async function balanceCents(){
          const b=(await request('GET','/finance/balance'))?.balance;
          if(typeof b!=='number'||!Number.isFinite(b))fail('balance_invalid');
          const n=Math.round(b*100);
          if(!Number.isSafeInteger(n)||Math.abs(b*100-n)>1e-6)fail('balance_invalid');
          return n;
        }
        stage='balance_check';
        const before=await balanceCents();
        recovery.balanceInitiallySufficient=before>=amountCents;
        // A prior HTTP400 alone does not establish its cause. Do not retry
        // a rejected refund with sufficient balance and no changed condition.
        if(before>=amountCents)fail('balance_sufficient_cause_unresolved');
        if(recoveryMode!=='fund'||!allowRefund)fail('balance_insufficient_readonly');
        if(!Number.isFinite(now.getTime()))fail('invalid_test_date');
        stage='funding_lookup';
        const list=await request('GET','/payments'+query(fundingRef));
        if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length>1)fail('funding_reference_ambiguous');
        // Any existing funding record requires read-only investigation, not
        // another charge or a second confirmation, even if it is PENDING.
        if(list.data.length!==0)fail('funding_already_exists');
        stage='funding_create';
        const f=await request('POST','/payments',{customer:customer.id,billingType:'PIX',value:fundingValue,
          dueDate:new Date(now.getTime()+3*86400000).toISOString().slice(0,10),
          description:fundingDescription,externalReference:fundingRef});
        const fundingId=f?.id;
        function checkFunding(value){
          if(!value||!idOk(fundingId,'pay_')||fundingId===id||value.id!==fundingId||value.customer!==customer.id||
             value.externalReference!==fundingRef||value.description!==fundingDescription||value.billingType!=='PIX'||
             value.value!==fundingValue||value.deleted===true||!empty(value.split)||!empty(value.refunds))fail('funding_mismatch');
        }
        checkFunding(f);
        stage='funding_readback';
        let current=await request('GET','/payments/'+fundingId);
        checkFunding(current);
        if(current.status!=='PENDING')fail('funding_not_pending');
        stage='funding_confirm';
        const confirmed=await request('POST','/sandbox/payment/'+fundingId+'/confirm');
        checkFunding(confirmed);
        stage='funding_reconciliation';
        current=await request('GET','/payments/'+fundingId);checkFunding(current);
        if(current.status!=='RECEIVED')fail('funding_not_received');
        recovery.fundingReceivedCents=10000;
        stage='balance_recheck';
        const after=await balanceCents();
        recovery.balanceAfterSufficient=after>=amountCents;
        if(after<amountCents)fail('balance_still_insufficient');
        if(after<=before)fail('balance_not_increased');
        stage='original_recheck';
        p=await request('GET',path);checkPayment(p);
        if(p.status!=='RECEIVED'||refundState(p)!=='none')fail('original_state_changed');
      }
      if(!allowRefund)fail('refund_not_found_readonly');
      stage='refund_request';
      // No retry: an ambiguous result must be investigated in read-only mode.
      const response=await request('POST',path+'/refund',{value:20,description:reason});
      checkPayment(response);
      stage='refund_readback';
      p=await request('GET',path);checkPayment(p);state=refundState(p);
      if(state==='none')fail('refund_not_visible');
    }
    if(state==='PENDING'){
      if(!allowRefund)fail('refund_pending_readonly');
      if(!['REFUND_REQUESTED','REFUND_IN_PROGRESS'].includes(p.status))fail('refund_state_mismatch');
      stage='refund_confirm';
      const response=await request('POST','/sandbox/payment/'+id+'/refund/confirm');
      checkPayment(response);
    }
    stage='reconciliation';
    p=await request('GET',path);checkPayment(p);
    if(p.status!=='REFUNDED'||refundState(p)!=='DONE')fail('refund_not_completed');
    const evidence=reconcileAsaasPayment({expected:{reference:paymentRef,amountCents},
      providerPayment:{provider:'asaas',paymentId:id,reference:p.externalReference,value:p.value,status:p.status}});
    if(!evidence.matched||evidence.candidateStatus!=='refunded'||evidence.financialTransitionAllowed!==false)fail('reconciliation_failed');
    return withRecovery({ok:true,stage,code:'sandbox_pix_refund_reconciled',amountCents,refundedCents:amountCents,providerStatus:p.status,refundStatus:'DONE',financialTransitionAllowed:false});
  }catch(error){
    const allowed=/^(request_outcome_unknown|invalid_response|http_[0-9]{1,3}|original_reference_not_unique|customer_mismatch|payment_mismatch|unexpected_refund_history|refund_not_found_readonly|payment_not_refundable|refund_not_visible|refund_pending_readonly|refund_state_mismatch|refund_not_completed|reconciliation_failed|invalid_recovery_mode|balance_invalid|balance_sufficient_cause_unresolved|balance_insufficient_readonly|invalid_test_date|funding_reference_ambiguous|funding_already_exists|funding_mismatch|funding_not_pending|funding_not_received|balance_still_insufficient|balance_not_increased|original_state_changed)$/;
    return withRecovery({ok:false,stage,code:allowed.test(error?.message??'')?error.message:'unexpected_failure'});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await runSandboxRefund({apiKey:process.env.ASAAS_SANDBOX_API_KEY,allowRefund:process.env.FC_REFUND_MODE==='refund'});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
