import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';

const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const ref='fraldacycle-premium-cycle2-sandbox-v1';
const name='FraldaCycle Cliente Teste';
const cpf='99991111140';
const description='FraldaCycle Premium ciclo 2 ficticio exclusivo Sandbox';
const remoteIp='203.0.113.10';
const amount=14.90;
const idOk=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'[A-Za-z0-9_-]{1,100}$').test(v);
const empty=v=>v==null||Array.isArray(v)&&v.length===0;
const paid=p=>p&&['CONFIRMED','RECEIVED'].includes(p.status);
const fail=code=>{throw Error(code);};

function dateInZone(now,addMonths=0){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=t=>Number(parts.find(p=>p.type===t)?.value);
 const d=new Date(Date.UTC(get('year'),get('month')-1+addMonths,get('day')));
 return {iso:d.toISOString().slice(0,10),month:d.getUTCMonth()+1,year:d.getUTCFullYear()};
}

export async function runSandboxPremiumCycle2({apiKey,fetchImpl=fetch,mode='read',now=new Date()}={}){
 let stage='authentication',createdInRun=false,cancelledInRun=false,manualSecondPayment=false;
 try{
  if(!['read','create','close'].includes(mode))fail('invalid_mode');
  const auth=await probeAsaasSandbox({apiKey,fetchImpl});
  if(!auth.ok)return {ok:false,stage,code:auth.code,financialTransitionAllowed:false};
  async function request(method,path,body,{json=true}={}){
   let r;
   try{r=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='GET'?15000:65000),headers:{accept:json?'application/json':'application/pdf','content-type':'application/json','user-agent':'FraldaCycle-premium-cycle2-sandbox/1.0',access_token:apiKey},...(body===undefined?{}:{body:JSON.stringify(body)})});}
   catch{fail('request_outcome_unknown');}
   if(!r?.ok)fail('http_'+(Number.isInteger(r?.status)&&r.status>=400&&r.status<=599?r.status:0));
   if(!json)return true;
   try{return await r.json();}catch{fail('invalid_response');}
  }
  function one(l){if(!l||!Array.isArray(l.data)||l.hasMore!==false||l.data.length>1)fail('ambiguous_reference');return l.data[0];}
  stage='customer_lookup';
  const c=one(await request('GET','/customers?externalReference='+encodeURIComponent(customerRef)+'&limit=2'));
  if(!c||!idOk(c.id,'cus_')||c.name!==name||c.externalReference!==customerRef||c.notificationDisabled!==true||c.cpfCnpj!==cpf)fail('customer_mismatch');
  function checkSubscription(s,id){
   if(!s||!idOk(s.id,'sub_')||(id&&s.id!==id)||s.customer!==c.id||s.externalReference!==ref||s.description!==description||s.billingType!=='CREDIT_CARD'||s.value!==amount||s.cycle!=='MONTHLY'||s.maxPayments!==2||!empty(s.split)||typeof s.deleted!=='boolean')fail('subscription_mismatch');
  }
  function checkPayment(p,sub){
   if(!p||!idOk(p.id,'pay_')||p.customer!==c.id||p.subscription!==sub||p.billingType!=='CREDIT_CARD'||p.value!==amount||p.deleted===true||p.installment!=null||!empty(p.split)||!empty(p.refunds)||typeof p.dueDate!=='string')fail('payment_mismatch');
  }
  const query='?externalReference='+encodeURIComponent(ref)+'&includeDeleted=true&limit=2';
  stage='subscription_lookup';
  let s=one(await request('GET','/subscriptions'+query));
  let token;
  if(!s){
   if(mode!=='create')fail('subscription_not_found_readonly');
   stage='owner_contact';
   const owner=await request('GET','/myAccount/commercialInfo/');
   const email=owner?.email,phone=typeof owner?.mobilePhone==='string'?owner.mobilePhone.replace(/\D/g,''):'';
   if(owner?.personType!=='JURIDICA'||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{10,11}$/.test(phone))fail('owner_contact_unavailable');
   stage='tokenization';
   token=(await request('POST','/creditCard/tokenizeCreditCard',{customer:c.id,creditCard:{holderName:name,number:'4444444444444444',expiryMonth:'12',expiryYear:String(now.getUTCFullYear()+3),ccv:'123'},creditCardHolderInfo:{name,email,cpfCnpj:cpf,postalCode:'89223005',addressNumber:'277',phone,mobilePhone:phone},remoteIp}))?.creditCardToken;
   if(typeof token!=='string'||!/^[A-Za-z0-9_-]{16,256}$/.test(token)||token===apiKey)fail('invalid_card_token');
   stage='subscription_recheck';
   if(one(await request('GET','/subscriptions'+query)))fail('subscription_already_exists');
   stage='subscription_create';
   s=await request('POST','/subscriptions/',{customer:c.id,billingType:'CREDIT_CARD',value:amount,nextDueDate:dateInZone(now).iso,cycle:'MONTHLY',description,externalReference:ref,creditCardToken:token,remoteIp,maxPayments:2});
   createdInRun=true;
  }
  checkSubscription(s);const subId=s.id;
  stage='subscription_readback';
  s=one(await request('GET','/subscriptions'+query));checkSubscription(s,subId);
  const paymentsPath='/payments?subscription='+encodeURIComponent(subId)+'&limit=3';
  stage='payments_readback';
  let list=await request('GET',paymentsPath);
  if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length!==2)fail('two_payments_not_found');
  let payments=list.data;for(const p of payments)checkPayment(p,subId);
  if(payments[0].id===payments[1].id||payments[0].dueDate===payments[1].dueDate)fail('payments_not_distinct');
  payments=payments.sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  let first=await request('GET','/payments/'+payments[0].id);checkPayment(first,subId);
  let second=await request('GET','/payments/'+payments[1].id);checkPayment(second,subId);
  if(!paid(first))fail('first_payment_not_confirmed');
  if(!paid(second)){
   if(mode!=='create')fail('second_payment_not_confirmed');
   if(!token){
    stage='recovery_owner_contact';
    const owner=await request('GET','/myAccount/commercialInfo/');
    const email=owner?.email,phone=typeof owner?.mobilePhone==='string'?owner.mobilePhone.replace(/\D/g,''):'';
    if(owner?.personType!=='JURIDICA'||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{10,11}$/.test(phone))fail('owner_contact_unavailable');
    stage='recovery_tokenization';
    token=(await request('POST','/creditCard/tokenizeCreditCard',{customer:c.id,creditCard:{holderName:name,number:'4444444444444444',expiryMonth:'12',expiryYear:String(now.getUTCFullYear()+3),ccv:'123'},creditCardHolderInfo:{name,email,cpfCnpj:cpf,postalCode:'89223005',addressNumber:'277',phone,mobilePhone:phone},remoteIp}))?.creditCardToken;
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{16,256}$/.test(token)||token===apiKey)fail('invalid_card_token');
   }
   stage='manual_second_payment';
   await request('POST','/payments/'+second.id+'/payWithCreditCard',{creditCardToken:token});
   manualSecondPayment=true;
   second=await request('GET','/payments/'+second.id);checkPayment(second,subId);
   if(!paid(second))fail('second_payment_not_confirmed');
  }
  if(!s.deleted&&(createdInRun||manualSecondPayment||mode==='close')){
   stage='cancel_recheck';
   s=one(await request('GET','/subscriptions'+query));checkSubscription(s,subId);
   if(!s.deleted){
    const result=await request('DELETE','/subscriptions/'+subId);
    if(result?.deleted!==true||result?.id!==subId)fail('cancellation_unproven');
    cancelledInRun=true;
   }
  }
  stage='final_reconciliation';
  s=one(await request('GET','/subscriptions'+query));checkSubscription(s,subId);
  if(!s.deleted)fail('recurrence_not_closed');
  list=await request('GET',paymentsPath);
  if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length!==2)fail('paid_payments_missing');
  for(const p of list.data){checkPayment(p,subId);const final=await request('GET','/payments/'+p.id);checkPayment(final,subId);if(!paid(final))fail('paid_payments_missing');}
  return {ok:true,stage,code:'sandbox_premium_two_paid_invoices_observed',amountCents:1490,paymentCount:2,distinctDueDates:true,cycle:'MONTHLY',maxPayments:2,subscriptionDeleted:true,createdInRun,cancelledInRun,manualSecondPayment,automaticSecondDebitProven:false,benefitsActivated:false,financialTransitionAllowed:false};
 }catch(e){
  const allowed=/^(invalid_mode|request_outcome_unknown|invalid_response|http_[0-9]{1,3}|ambiguous_reference|customer_mismatch|subscription_mismatch|payment_mismatch|subscription_not_found_readonly|owner_contact_unavailable|invalid_card_token|subscription_already_exists|two_payments_not_found|payments_not_distinct|first_payment_not_confirmed|second_payment_not_confirmed|cancellation_unproven|recurrence_not_closed|paid_payments_missing)$/;
  return {ok:false,stage,code:allowed.test(e?.message??'')?e.message:'unexpected_failure',createdInRun,cancelledInRun,manualSecondPayment,automaticSecondDebitProven:false,benefitsActivated:false,financialTransitionAllowed:false};
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const mode=process.env.GITHUB_RUN_ATTEMPT==='1'?process.env.FC_PREMIUM_CYCLE2_MODE:'read';
 const proof=await runSandboxPremiumCycle2({apiKey:process.env.ASAAS_SANDBOX_API_KEY,mode});
 console.log(JSON.stringify(proof));
 if(!proof.ok)process.exitCode=1;
}
