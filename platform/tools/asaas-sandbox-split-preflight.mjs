import {pathToFileURL} from 'node:url';
import {probeAsaasSandbox} from './asaas-sandbox-probe.mjs';

const origin='https://api-sandbox.asaas.com/v3';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const fundingRef='fraldacycle-fc501-synthetic-balance-v1';
const fundingDescription='FraldaCycle FC501 saldo ficticio exclusivo Sandbox';
const query=ref=>'?externalReference='+encodeURIComponent(ref)+'&limit=2';
const idOk=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_-]{1,100}$').test(id);
const empty=v=>v==null||Array.isArray(v)&&v.length===0;
function cents(v){
  if(typeof v!=='number'||!Number.isFinite(v)||v<0||!Number.isSafeInteger(Math.round(v*100))||Math.abs(v*100-Math.round(v*100))>1e-6)throw Error('invalid_provider_amount');
  return Math.round(v*100);
}
// Planning only: preserve the approved product-sale commission on gross.
// No fee estimate, payout or split creation is authorized by this function.
export function previewGrossCommission({grossCents,netCents}={}){
  if(!Number.isSafeInteger(grossCents)||grossCents<=0||!Number.isSafeInteger(netCents)||netCents<0||netCents>grossCents)throw Error('invalid_sale_amount');
  const commission=Number((BigInt(grossCents)*8n+50n)/100n);
  const netPercentCommission=Number((BigInt(netCents)*8n+50n)/100n);
  const processing=grossCents-netCents;
  const enough=netCents>=commission;
  return {grossCents,netCents,processingCents:processing,platformGrossCommissionCents:commission,
    platformNetPercentCommissionCents:netPercentCommission,
    netPercentShortfallCents:commission-netPercentCommission,
    sellerNetCents:enough?netCents-commission:null,
    commissionFunded:enough,splitAllowed:false,payoutAllowed:false};
}
export async function inspectSandboxSplit({apiKey,fetchImpl=fetch}={}){
  let stage='authentication';
  try{
    const auth=await probeAsaasSandbox({apiKey,fetchImpl});
    if(!auth.ok)return {ok:false,stage,code:auth.code};
    async function get(path){
      const response=await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{accept:'application/json','user-agent':'FraldaCycle-sandbox-split-preflight/1.0',access_token:apiKey}});
      if(!response?.ok)throw Error('read_failed');
      return await response.json();
    }
    function one(list){if(!list||!Array.isArray(list.data)||list.hasMore!==false||list.data.length!==1)throw Error('reference_not_unique');return list.data[0];}
    stage='customer_lookup';
    const c=one(await get('/customers'+query(customerRef)));
    if(!c||!idOk(c.id,'cus_')||c.externalReference!==customerRef||c.name!=='FraldaCycle Cliente Teste'||c.notificationDisabled!==true)throw Error('customer_mismatch');
    stage='funding_lookup';
    const found=one(await get('/payments'+query(fundingRef)));
    const id=found?.id;
    function check(p){
      if(!p||!idOk(id,'pay_')||p.id!==id||p.customer!==c.id||p.externalReference!==fundingRef||p.description!==fundingDescription||p.billingType!=='PIX'||p.value!==100||p.status!=='RECEIVED'||p.deleted===true||!empty(p.split)||!empty(p.refunds))throw Error('funding_mismatch');
    }
    check(found);
    stage='funding_readback';
    const p=await get('/payments/'+id);check(p);
    const preview=previewGrossCommission({grossCents:cents(p.value),netCents:cents(p.netValue)});
    // List availability is not authorization to use any recipient.
    // Never log account records, wallet identifiers, personal data or keys.
    stage='subaccount_inventory';
    let inventory='unavailable';
    try{
      const a=await get('/accounts?limit=2&offset=0');
      if(a&&Array.isArray(a.data)&&a.data.length<=2&&typeof a.hasMore==='boolean'){
        if(a.data.length===0&&a.hasMore===false)inventory='none';
        else if(a.data.length>0)inventory='exists_unverified';
      }
    }catch{/* no provider error body exposed */}
    return {ok:true,stage:'preflight',code:'sandbox_split_preflight_observed',preview,
      subaccountInventory:inventory,splitEnabled:'not_verified',recipientAuthorized:false,
      financialTransitionAllowed:false};
  }catch(e){
    const allowed=['read_failed','reference_not_unique','customer_mismatch','funding_mismatch','invalid_provider_amount','invalid_sale_amount'];
    return {ok:false,stage,code:allowed.includes(e?.message)?e.message:'inspection_failed'};
  }
}

/* Inspect only the existing synthetic seller's Escrow configuration.
 * A configuration response does not prove a guarantee or approve activation. */
export async function inspectSandboxEscrow({apiKey,fetchImpl=fetch,scope='seller'}={}){
  let stage='authentication';
  const result=extra=>({stage,scope:scope==='default'?'default':'seller',configurationChanged:false,guaranteeProven:false,financialTransitionAllowed:false,payoutAllowed:false,...extra});
  try{
    const auth=await probeAsaasSandbox({apiKey,fetchImpl});
    if(!auth.ok)return result({ok:false,code:auth.code});
    async function get(path){
      const response=await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/json','user-agent':'FraldaCycle-sandbox-escrow-preflight/1.0',access_token:apiKey}});
      if(!response?.ok)throw Error('http_'+(Number.isInteger(response?.status)?response.status:0));
      return response.json();
    }
    function describe(config,code){
    if(typeof config?.enabled!=='boolean'||(config.isFeePayer!=null&&typeof config.isFeePayer!=='boolean')||(config.daysToExpire!=null&&(!Number.isInteger(config.daysToExpire)||config.daysToExpire<1||config.daysToExpire>45))||(config.enabled&&config.daysToExpire==null))throw Error('configuration_unrecognized');
    return result({ok:true,code:code,enabled:config.enabled,daysToExpire:config.daysToExpire??null,feePayer:typeof config.isFeePayer==='boolean'?(config.isFeePayer?'seller':'parent'):'unreported'});
    }
    if(!['seller','default'].includes(scope))throw Error('invalid_scope');
    if(scope==='default'){
      stage='default_escrow_configuration';
      const config=await get('/accounts/escrow');
      return describe(config,'default_escrow_configuration_observed');
    }
    stage='seller_inventory';
    const a=await get('/accounts?limit=100&offset=0');
    if(!Array.isArray(a?.data)||a.hasMore!==false)throw Error('inventory_incomplete');
    const sellers=a.data.filter(v=>v?.email==='fraldacycle.fc530.seller.r2@example.com');
    const seller=sellers[0];
    const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{3,128}$/.test(v);
    if(sellers.length!==1||!safeId(seller?.id)||!safeId(seller?.walletId)||a.data.filter(v=>v?.id===seller.id).length!==1||a.data.filter(v=>v?.walletId===seller.walletId).length!==1)throw Error('seller_mismatch');
    stage='escrow_configuration';
    const config=await get('/accounts/'+encodeURIComponent(seller.id)+'/escrow');
    return describe(config,'seller_escrow_configuration_observed');
  }catch(e){
    const known=/^(http_\d+|inventory_incomplete|seller_mismatch|configuration_unrecognized|invalid_scope)$/;
    return result({ok:false,code:known.test(e?.message??'')?e.message:'inspection_failed'});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const mode=process.env.FC_SPLIT_PREFLIGHT_MODE;
  const inspect=mode==='escrow'||mode==='escrow-default'?inspectSandboxEscrow:inspectSandboxSplit;
  const proof=await inspect({apiKey:process.env.ASAAS_SANDBOX_API_KEY,scope:mode==='escrow-default'?'default':'seller'});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
