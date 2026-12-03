import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';
const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1',ref='fraldacycle-fc525-synthetic-premium-v1';
const name='FraldaCycle Cliente Teste',cpf='99991111140',description='FraldaCycle FC525 Premium ficticio exclusivo Sandbox';
const remoteIp='203.0.113.10',amount=14.90;
const idOk=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'[A-Za-z0-9_-]{1,100}$').test(v);
const empty=v=>v==null||Array.isArray(v)&&v.length===0;
const fail=code=>{throw Error(code);};
const paid=p=>p&&['CONFIRMED','RECEIVED'].includes(p.status);
const query='?externalReference='+encodeURIComponent(ref)+'&includeDeleted=true&limit=2';
function today(now){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=t=>parts.find(p=>p.type===t)?.value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
export async function runSandboxPremium({apiKey,fetchImpl=fetch,mode='read',now=new Date()}={}){
 let stage='authentication',createdInRun=false,cancelledInRun=false,subscriptionLocated=false;
 try{
  if(!['read','create','close'].includes(mode))fail('invalid_mode');
  const auth=await probeAsaasSandbox({apiKey,fetchImpl});
  if(!auth.ok)return {ok:false,stage,code:auth.code,benefitsActivated:false,financialTransitionAllowed:false};
  async function request(method,path,body){
   let r;
   try{r=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='GET'?10000:65000),
    headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-fc525-sandbox/1.0',access_token:apiKey},...(body===undefined?{}:{body:JSON.stringify(body)})});}
   catch{fail('request_outcome_unknown');}
   if(!r?.ok)fail('http_'+(Number.isInteger(r?.status)&&r.status>=400&&r.status<=599?r.status:0));
   try{return await r.json();}catch{fail('invalid_response');}
  }
  function one(l){if(!l||!Array.isArray(l.data)||l.hasMore!==false||l.data.length>1)fail('ambiguous_reference');return l.data[0];}
  stage='customer_lookup';
  const c=one(await request('GET','/customers?externalReference='+encodeURIComponent(customerRef)+'&limit=2'));
  if(!c||!idOk(c.id,'cus_')||c.name!==name||c.externalReference!==customerRef||c.notificationDisabled!==true||c.cpfCnpj!==cpf)fail('customer_mismatch');
  function check(s,id){
   if(!s||!idOk(s.id,'sub_')||(id!==undefined&&s.id!==id)||s.customer!==c.id||s.externalReference!==ref||s.description!==description||s.billingType!=='CREDIT_CARD'||s.value!==amount||s.cycle!=='MONTHLY'||s.maxPayments!==1||!empty(s.split)||typeof s.deleted!=='boolean')fail('subscription_mismatch');
  }
  function checkPayment(p,id,sub){
   if(!p||!idOk(p.id,'pay_')||(id!==undefined&&p.id!==id)||p.customer!==c.id||p.subscription!==sub||p.billingType!=='CREDIT_CARD'||p.value!==amount||p.deleted===true||p.installment!=null||!empty(p.split)||!empty(p.refunds))fail('payment_mismatch');
  }
  stage='subscription_lookup';
  let s=one(await request('GET','/subscriptions'+query));
  if(!s){
   if(mode!=='create')fail('subscription_not_found_readonly');
   stage='owner_contact';
   const owner=await request('GET','/myAccount/commercialInfo/');
   const email=owner?.email,phone=typeof owner?.mobilePhone==='string'?owner.mobilePhone.replace(/\D/g,''):'';
   if(owner?.personType!=='JURIDICA'||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{10,11}$/.test(phone))fail('owner_contact_unavailable');
   stage='tokenization';
   const token=(await request('POST','/creditCard/tokenizeCreditCard',{customer:c.id,creditCard:{holderName:name,number:'4444444444444444',expiryMonth:'12',expiryYear:String(now.getUTCFullYear()+3),ccv:'123'},creditCardHolderInfo:{name,email,cpfCnpj:cpf,postalCode:'89223005',addressNumber:'277',phone,mobilePhone:phone},remoteIp}))?.creditCardToken;
   if(typeof token!=='string'||!/^[A-Za-z0-9_-]{16,256}$/.test(token)||token===apiKey||token==='4444444444444444')fail('invalid_card_token');
   stage='subscription_recheck';
   if(one(await request('GET','/subscriptions'+query)))fail('subscription_already_exists');
   stage='subscription_create';
   s=await request('POST','/subscriptions/',{customer:c.id,billingType:'CREDIT_CARD',value:amount,nextDueDate:today(now),cycle:'MONTHLY',description,externalReference:ref,creditCardToken:token,remoteIp,maxPayments:1});
   createdInRun=true;
  }
  check(s);const id=s.id;subscriptionLocated=true;
  stage='subscription_readback';
  s=one(await request('GET','/subscriptions'+query));check(s,id);
  const paymentsPath='/payments?subscription='+encodeURIComponent(id)+'&limit=2';
  stage='first_payment';
  let p=one(await request('GET',paymentsPath));
  let confirmed=false;
  if(p){
   checkPayment(p,undefined,id);const paymentId=p.id;p=await request('GET','/payments/'+paymentId);checkPayment(p,paymentId,id);
   confirmed=!!paid(p);
  }
  // An existing active subscription is never removed in read/create mode.
  // Explicit close is recovery-only; creation may close only its own newly created object.
  if(!s.deleted&&(createdInRun||mode==='close')){
   stage='cancel_recheck';
   s=one(await request('GET','/subscriptions'+query));check(s,id);
   if(!s.deleted){
    stage='cancel';
    const result=await request('DELETE','/subscriptions/'+id);
    if(result?.deleted!==true||result?.id!==id)fail('cancellation_unproven');
    cancelledInRun=true;
   }
  }
  stage='cancel_readback';
  s=one(await request('GET','/subscriptions'+query));check(s,id);
  if(s.deleted!==true)fail('recurrence_not_closed');
  stage='payment_preservation';
  const after=one(await request('GET',paymentsPath));
  if(!after)fail(confirmed?'paid_payment_missing':'first_payment_not_confirmed');
  checkPayment(after,p?.id,id);
  const final=await request('GET','/payments/'+after.id);checkPayment(final,after.id,id);
  if(!paid(final))fail('first_payment_not_confirmed');
  // State observed only after cancellation cannot prove preservation across cancellation.
  if(cancelledInRun&&!confirmed)fail('first_payment_not_confirmed');
  return {ok:true,stage:'reconciliation',code:'sandbox_premium_payment_and_cancellation_observed',amountCents:1490,providerStatus:final.status,cycle:'MONTHLY',maxPayments:1,subscriptionDeleted:true,createdInRun,cancelledInRun,paymentPreservedAcrossCancellation:cancelledInRun&&confirmed,benefitsActivated:false,financialTransitionAllowed:false};
 }catch(e){
  const allowed=/^(invalid_mode|request_outcome_unknown|invalid_response|http_[0-9]{1,3}|ambiguous_reference|customer_mismatch|subscription_mismatch|payment_mismatch|subscription_not_found_readonly|owner_contact_unavailable|invalid_card_token|subscription_already_exists|cancellation_unproven|recurrence_not_closed|paid_payment_missing|first_payment_not_confirmed)$/;
  return {ok:false,stage,code:allowed.test(e?.message??'')?e.message:'unexpected_failure',createdInRun,cancelledInRun,subscriptionLocated,benefitsActivated:false,financialTransitionAllowed:false};
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const mode=process.env.GITHUB_RUN_ATTEMPT==='1'?process.env.FC_PREMIUM_MODE:'read';
 const proof=await runSandboxPremium({apiKey:process.env.ASAAS_SANDBOX_API_KEY,mode});
 console.log(JSON.stringify(proof));
 if(!proof.ok)process.exitCode=1;
}
