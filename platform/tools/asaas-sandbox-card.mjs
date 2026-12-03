import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';
import {reconcileAsaasPayment} from '../packages/contracts/asaas-payment-reconciliation.js';

const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const paymentRef='fraldacycle-fc522-synthetic-card-v1';
const name='FraldaCycle Cliente Teste',cpf='99991111140';
const description='FraldaCycle FC522 cartao ficticio exclusivo Sandbox';
const amountCents=2000;
const remoteIp='203.0.113.10'; // TEST-NET-3: example IP in Asaas sandbox documentation, not a real device.
const idOk=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'[A-Za-z0-9_-]{1,100}$').test(v);
const query=r=>'?externalReference='+encodeURIComponent(r)+'&limit=2';
const fail=code=>{throw Error(code);};
const empty=v=>v==null||Array.isArray(v)&&v.length===0;

export async function runSandboxTokenizedCard({apiKey,fetchImpl=fetch,allowCreate=false,now=new Date()}={}){
 let stage='authentication';
 let tokenizedInRun=false;
 try{
  const auth=await probeAsaasSandbox({apiKey,fetchImpl});
  if(!auth.ok)return {ok:false,stage,code:auth.code,financialTransitionAllowed:false};
  async function request(method,path,body){
   let r;
   try{r=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='POST'?65000:10000),
    headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-fc522-sandbox/1.0',access_token:apiKey},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});}
   catch{fail('request_outcome_unknown');}
   if(!r?.ok)fail('http_'+(Number.isInteger(r?.status)&&r.status>=400&&r.status<=599?r.status:0));
   try{return await r.json();}catch{fail('invalid_response');}
  }
  function one(l){if(!l||!Array.isArray(l.data)||l.hasMore!==false||l.data.length>1)fail('ambiguous_reference');return l.data[0];}
  stage='customer_lookup';
  const c=one(await request('GET','/customers'+query(customerRef)));
  if(!c||!idOk(c.id,'cus_')||c.name!==name||c.externalReference!==customerRef||c.notificationDisabled!==true||c.cpfCnpj!==cpf)fail('customer_mismatch');
  function check(p,id){
   if(!p||!idOk(p.id,'pay_')||(id!==undefined&&p.id!==id)||p.customer!==c.id||p.externalReference!==paymentRef||p.description!==description||
    p.billingType!=='CREDIT_CARD'||p.value!==amountCents/100||p.deleted===true||!empty(p.split)||!empty(p.refunds)||p.subscription!=null||p.installment!=null)fail('payment_mismatch');
  }
  stage='payment_lookup';
  let p=one(await request('GET','/payments'+query(paymentRef)));
  if(!p){
   if(allowCreate!==true)fail('payment_not_found_readonly');
   // The only non-fictitious fields can be the account owner's authorized contact channels.
   // No real card, customer identity, or contact belonging to a third party is submitted.
   stage='owner_contact';
   const owner=await request('GET','/myAccount/commercialInfo/');
   const email=owner?.email,phone=typeof owner?.mobilePhone==='string'?owner.mobilePhone.replace(/\D/g,''):'';
   if(owner?.personType!=='JURIDICA'||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{10,11}$/.test(phone))fail('owner_contact_unavailable');
   stage='tokenization';
   const tokenResponse=await request('POST','/creditCard/tokenizeCreditCard',{customer:c.id,
    creditCard:{holderName:name,number:'4444444444444444',expiryMonth:'12',expiryYear:String(now.getUTCFullYear()+3),ccv:'123'},
    creditCardHolderInfo:{name,email,cpfCnpj:cpf,postalCode:'89223005',addressNumber:'277',phone,mobilePhone:phone},remoteIp});
   const token=tokenResponse?.creditCardToken;
   if(typeof token!=='string'||!/^[A-Za-z0-9_-]{16,256}$/.test(token)||token===apiKey||token==='4444444444444444')fail('invalid_card_token');
   tokenizedInRun=true;
   stage='payment_recheck';
   if(one(await request('GET','/payments'+query(paymentRef))))fail('payment_already_exists');
   stage='payment_create';
   p=await request('POST','/payments/',{customer:c.id,billingType:'CREDIT_CARD',value:amountCents/100,
    dueDate:new Date(now.getTime()+3*86400000).toISOString().slice(0,10),description,externalReference:paymentRef,creditCardToken:token,remoteIp,postalService:false});
  }
  check(p);
  stage='payment_readback';
  const id=p.id;
  p=await request('GET','/payments/'+id);check(p,id);
  stage='reconciliation';
  if(!['CONFIRMED','RECEIVED'].includes(p.status))fail('payment_not_confirmed');
  const evidence=reconcileAsaasPayment({expected:{reference:paymentRef,amountCents},providerPayment:{provider:'asaas',paymentId:id,reference:p.externalReference,value:p.value,status:p.status}});
  if(!evidence.matched||evidence.candidateStatus!=='paid'||evidence.financialTransitionAllowed!==false)fail('reconciliation_failed');
  return {ok:true,stage,code:'sandbox_card_payment_reconciled',amountCents,providerStatus:p.status,tokenizedInRun,financialTransitionAllowed:false};
 }catch(e){
  const allowed=/^(request_outcome_unknown|invalid_response|http_[0-9]{1,3}|ambiguous_reference|customer_mismatch|payment_not_found_readonly|payment_mismatch|owner_contact_unavailable|invalid_card_token|payment_already_exists|payment_not_confirmed|reconciliation_failed)$/;
  return {ok:false,stage,code:allowed.test(e?.message??'')?e.message:'unexpected_failure',tokenizedInRun,financialTransitionAllowed:false};
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const proof=await runSandboxTokenizedCard({apiKey:process.env.ASAAS_SANDBOX_API_KEY,allowCreate:process.env.FC_CARD_MODE==='create'&&process.env.GITHUB_RUN_ATTEMPT==='1'});
 console.log(JSON.stringify(proof));
 if(!proof.ok)process.exitCode=1;
}
