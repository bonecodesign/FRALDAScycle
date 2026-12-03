import {pathToFileURL} from 'node:url';
const origin='https://api-sandbox.asaas.com/v3';
function accountKind(body){
  const digits=typeof body?.cpfCnpj==='string'?body.cpfCnpj.replace(/[.\-\/\s]/g,''):'';
  if(body?.personType==='JURIDICA'&&/^\d{14}$/.test(digits))return 'company';
  if(body?.personType==='FISICA'&&/^\d{11}$/.test(digits))return 'individual';
  return 'unknown';
}
export async function inspectSellerEligibility({apiKey,fetchImpl=fetch}={}){
  let stage='authentication';
  const fail=code=>({ok:false,stage,code,subaccountCreationAllowed:false,financialTransitionAllowed:false});
  if(typeof apiKey!=='string'||!/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(apiKey))return fail('sandbox_key_required');
  try{
    async function get(path){
      const r=await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/json','user-agent':'FraldaCycle-seller-preflight/1.0',access_token:apiKey}});
      if(!r?.ok)throw Error('read_failed');
      return await r.json();
    }
    const s=await get('/myAccount/status/');
    if(!s||typeof s.general!=='string')return fail('invalid_account_status');
    stage='commercial_info';
    const parentKind=accountKind(await get('/myAccount/commercialInfo/'));
    stage='subaccount_inventory';
    const a=await get('/accounts?limit=2&offset=0');
    const inventory=a&&Array.isArray(a.data)&&a.data.length<=2&&typeof a.hasMore==='boolean'?a.data.length>0?'exists_unverified':a.hasMore===false?'none':'unknown':'unknown';
    const blockers=[];
    if(s.general!=='APPROVED')blockers.push('parent_approval_not_proven');
    if(parentKind!=='company')blockers.push(parentKind==='individual'?'parent_is_individual':'parent_type_unknown');
    if(inventory!=='none')blockers.push('inventory_not_empty_or_unverified');
    return {ok:true,stage:'eligibility',code:'sandbox_seller_eligibility_observed',parentKind,parentApproved:s.general==='APPROVED',subaccountInventory:inventory,eligibleForPreparation:blockers.length===0,blockers,splitEnabled:'not_verified',subaccountCreationAllowed:false,financialTransitionAllowed:false};
  }catch{return fail('inspection_failed');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await inspectSellerEligibility({apiKey:process.env.ASAAS_SANDBOX_API_KEY});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
