import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';
import {reconcileAsaasPayment} from '../packages/contracts/asaas-payment-reconciliation.js';

const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const paymentRef='fraldacycle-fc492-synthetic-pix-v1';
const reason='FraldaCycle FC498 estorno integral ficticio';
const query=ref=>'?externalReference='+encodeURIComponent(ref)+'&limit=2';
const idOk=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_-]{1,100}$').test(id);
const empty=v=>v==null||Array.isArray(v)&&v.length===0;
const statusOf=(s,allowed)=>allowed.includes(s)?s:'UNKNOWN';

// Diagnostic labels only. The three documented refund states remain the
// sole recognized states for financial interpretation. Other names are
// candidates for investigation, never authorization to confirm or retry.
const diagnosticStatuses=['PENDING','DONE','CANCELLED','CANCELED','AWAITING_CRITICAL_ACTION_AUTHORIZATION',
  'AWAITING_AUTHORIZATION','AWAITING_APPROVAL','AWAITING_REQUEST','AWAITING_CONFIRMATION',
  'PROCESSING','IN_PROGRESS','BANK_PROCESSING','SCHEDULED','REQUESTED','REFUSED','DENIED',
  'FAILED','ERROR','REJECTED','REFUND_REQUESTED','REFUND_IN_PROGRESS','REFUNDED',
  'AWAITING_CHECKOUT_RISK_ANALYSIS_REQUEST','AWAITING_RISK_ANALYSIS','AWAITING_CHECKOUT_RISK_ANALYSIS',
  'AUTHORIZED','APPROVED','SUCCESS','COMPLETED','RECEIVED','CONFIRMED','CREATED','AWAITING_PROCESSING',
  'AWAITING_BANK_PROCESSING','AWAITING_BANK_CONFIRMATION','PENDING_AUTHORIZATION','PENDING_APPROVAL',
  'AWAITING_PAYMENT','AWAITING_VALIDATION','AWAITING_CHECKOUT','AWAITING_CRITICAL_AUTHORIZATION',
  'AWAITING_CHECKOUT_RISK_ANALYSIS_APPROVAL','AWAITING_RISK_ANALYSIS_APPROVAL','NOT_AUTHORIZED'];
function diagnoseStatus(value){
  if(value===undefined)return {kind:'missing'};
  if(value===null)return {kind:'null'};
  if(typeof value!=='string')return {kind:'non_string',type:Array.isArray(value)?'array':typeof value};
  if(diagnosticStatuses.includes(value))return {kind:'candidate',label:value};
  const normalized=value.trim().toUpperCase();
  if(diagnosticStatuses.includes(normalized))return {kind:'noncanonical_candidate',label:normalized};
  return {kind:'unrecognized_string',enumLike:/^[A-Z][A-Z_]{0,63}$/.test(value)};
}
function rawStatuses(value){
  const rows=Array.isArray(value)?value:value?.data;
  return Array.isArray(rows)&&rows.length<=10?rows.map(r=>r?.status):null;
}

function cents(v){if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>20)return null;const n=Math.round(v*100);return Math.abs(v*100-n)<1e-6?n:null;}
function describe(rows){
  if(rows==null)return {shape:'absent',count:0,items:[]};
  if(!Array.isArray(rows))return {shape:'invalid',count:null,items:[]};
  if(rows.length>10)return {shape:'excessive',count:rows.length,items:[]};
  return {shape:'array',count:rows.length,items:rows.map(r=>({
    status:statusOf(r?.status,['PENDING','DONE','CANCELLED']),
    statusDiagnostic:diagnoseStatus(r?.status),
    cents:cents(r?.value),
    description:r?.description===reason?'expected':r?.description==null||r.description===''?'absent':'different',
    noSplits:empty(r?.refundedSplits),
  }))};
}
function completeList(value){
  if(Array.isArray(value))return describe(value);
  if(value&&Array.isArray(value.data)&&value.hasMore===false&&(!Object.hasOwn(value,'totalCount')||value.totalCount===value.data.length))return describe(value.data);
  return {shape:'incomplete',count:null,items:[]};
}
export async function inspectSandboxRefund({apiKey,fetchImpl=fetch}={}){
  let stage='authentication';
  try{
    const auth=await probeAsaasSandbox({apiKey,fetchImpl});
    if(!auth.ok)return {ok:false,stage,code:auth.code};
    async function get(path){
      const response=await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{accept:'application/json','user-agent':'FraldaCycle-sandbox-refund-inspection/1.0',access_token:apiKey}});
      if(!response?.ok)throw Error('read_failed');
      return await response.json();
    }
    function one(list){if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length!==1)throw Error('reference_not_unique');return list.data[0];}
    stage='customer';
    const c=one(await get('/customers'+query(customerRef)));
    if(!c||!idOk(c.id,'cus_')||c.externalReference!==customerRef||c.name!=='FraldaCycle Cliente Teste'||c.notificationDisabled!==true)throw Error('customer_mismatch');
    stage='payment';
    const found=one(await get('/payments'+query(paymentRef)));
    const id=found?.id;
    function check(p){if(!p||!idOk(id,'pay_')||p.id!==id||p.customer!==c.id||p.externalReference!==paymentRef||p.billingType!=='PIX'||p.value!==20||p.deleted===true||!empty(p.split))throw Error('payment_mismatch');}
    check(found);
    const p=await get('/payments/'+id);check(p);
    const providerStatus=statusOf(p.status,['RECEIVED','REFUNDED','REFUND_REQUESTED','REFUND_IN_PROGRESS','PARTIALLY_REFUNDED']);
    const embedded=describe(p.refunds);
    stage='history';
    let history,historyResponse;
    try{historyResponse=await get('/payments/'+id+'/refunds');history=completeList(historyResponse);}catch{return {ok:false,stage,code:'history_read_failed',providerStatus,embedded};}
    const left=rawStatuses(p.refunds),right=rawStatuses(historyResponse);
    const rawStatusAgreement=left!==null&&right!==null&&left.length===right.length&&left.every((v,i)=>(v===null||v===undefined||typeof v==='string')&&v===right[i]);
    const same=rawStatusAgreement&&embedded.shape==='array'&&history.shape==='array'&&embedded.count===history.count&&JSON.stringify(embedded.items)===JSON.stringify(history.items);
    const evidence={providerStatus,embedded,history,consistent:same,rawStatusAgreement,financialTransitionAllowed:false};
    if(!same||history.count!==1)return {ok:false,stage,code:'history_needs_review',...evidence};
    const r=history.items[0];
    if(r.status!=='DONE'||r.cents!==2000||!r.noSplits||r.description==='different'||providerStatus!=='REFUNDED')return {ok:false,stage,code:'refund_not_proven',...evidence};
    // Missing descriptions cannot prove the exact request's attribution.
    // Exact original synthetic payment + matching complete histories prove
    // only the amount returned, not which request caused it.
    const match=reconcileAsaasPayment({expected:{reference:paymentRef,amountCents:2000},providerPayment:{provider:'asaas',paymentId:id,reference:p.externalReference,value:p.value,status:p.status}});
    if(!match.matched||match.candidateStatus!=='refunded'||match.financialTransitionAllowed!==false)return {ok:false,stage,code:'reconciliation_failed',...evidence};
    return {ok:true,stage,code:'sandbox_original_refund_observed',refundedCents:2000,requestDescriptionMatched:r.description==='expected',...evidence};
  }catch(e){
    const allowed=['read_failed','reference_not_unique','customer_mismatch','payment_mismatch'];
    return {ok:false,stage,code:allowed.includes(e?.message)?e.message:'inspection_failed'};
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await inspectSandboxRefund({apiKey:process.env.ASAAS_SANDBOX_API_KEY});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
