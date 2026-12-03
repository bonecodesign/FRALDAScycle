import { pathToFileURL } from 'node:url';
import { probeAsaasSandbox } from './asaas-sandbox-probe.mjs';
import { reconcileAsaasPayment } from '../packages/contracts/asaas-payment-reconciliation.js';

const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const paymentRef='fraldacycle-fc492-synthetic-pix-v1';
const name='FraldaCycle Cliente Teste';
// CPF fictício publicado pelo Asaas para simulações de transferências Sandbox.
const testCpf='99991111140';
const amountCents=2000;
const idOk=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_-]{1,100}$').test(id);
const fail=(code)=>{throw new Error(code);};
const paid=(status)=>status==='RECEIVED'||status==='CONFIRMED';
const query=(ref)=>'?externalReference='+encodeURIComponent(ref)+'&limit=2';

export async function runSandboxPix({apiKey,fetchImpl=fetch,allowCreate=false,now=new Date()}={}){
  let stage='authentication';
  try{
    const auth=await probeAsaasSandbox({apiKey,fetchImpl});
    if(!auth.ok)return {ok:false,stage,code:auth.code};
    async function request(method,path,body){
      let response;
      try{
        response=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),
          headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-sandbox-pix/1.0',access_token:apiKey},
          ...(body===undefined?{}:{body:JSON.stringify(body)})});
      }catch{fail('request_outcome_unknown');}
      if(!response?.ok)fail('http_'+(Number.isInteger(response?.status)&&response.status>=400&&response.status<=599?response.status:0));
      try{return await response.json();}catch{fail('invalid_response');}
    }
    function one(list){
      if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length>1)fail('ambiguous_reference');
      return list.data[0];
    }
    function checkCustomer(c){
      if(!c||!idOk(c.id,'cus_')||c.externalReference!==customerRef||c.name!==name||c.notificationDisabled!==true)fail('customer_mismatch');
    }
    stage='customer_lookup';
    let customer=one(await request('GET','/customers'+query(customerRef)));
    if(!customer){
      if(!allowCreate)fail('customer_not_found_readonly');
      stage='customer_create';
      customer=await request('POST','/customers',{name,cpfCnpj:testCpf,externalReference:customerRef,notificationDisabled:true});
    }
    checkCustomer(customer);
    stage='payment_lookup';
    let payment=one(await request('GET','/payments'+query(paymentRef)));
    if(!payment){
      if(!allowCreate)fail('payment_not_found_readonly');
      stage='payment_create';
      const dueDate=new Date(now.getTime()+3*86400000).toISOString().slice(0,10);
      payment=await request('POST','/payments',{customer:customer.id,billingType:'PIX',value:amountCents/100,dueDate,
        description:'FraldaCycle FC492 teste Sandbox sem valor real',externalReference:paymentRef});
    }
    function checkPayment(p,id){
      if(!p||!idOk(p.id,'pay_')||(id!==undefined&&p.id!==id)||p.customer!==customer.id||p.billingType!=='PIX'||p.externalReference!==paymentRef||p.value!==amountCents/100)fail('payment_mismatch');
    }
    checkPayment(payment);
    const id=payment.id;
    stage='payment_readback';
    payment=await request('GET','/payments/'+id);
    checkPayment(payment,id);
    if(payment.status==='PENDING'&&allowCreate){
      stage='payment_confirm';
      const confirmed=await request('POST','/sandbox/payment/'+id+'/confirm');
      checkPayment(confirmed,id);
    }else if(!paid(payment.status)){
      fail('payment_not_confirmable');
    }
    stage='reconciliation';
    payment=await request('GET','/payments/'+id);
    checkPayment(payment,id);
    if(!paid(payment.status))fail('payment_not_confirmed');
    const evidence=reconcileAsaasPayment({expected:{reference:paymentRef,amountCents},
      providerPayment:{provider:'asaas',paymentId:id,reference:payment.externalReference,value:payment.value,status:payment.status}});
    if(!evidence.matched||evidence.candidateStatus!=='paid'||evidence.financialTransitionAllowed!==false)fail('reconciliation_failed');
    return {ok:true,stage,code:'sandbox_pix_reconciled',amountCents,providerStatus:payment.status,financialTransitionAllowed:false};
  }catch(error){
    const allowed=/^(request_outcome_unknown|invalid_response|http_[0-9]{1,3}|ambiguous_reference|customer_not_found_readonly|customer_mismatch|payment_not_found_readonly|payment_mismatch|payment_not_confirmable|payment_not_confirmed|reconciliation_failed)$/;
    return {ok:false,stage,code:allowed.test(error?.message??'')?error.message:'unexpected_failure'};
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await runSandboxPix({apiKey:process.env.ASAAS_SANDBOX_API_KEY,allowCreate:process.env.FC_PIX_MODE==='create'});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
