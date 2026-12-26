import {pathToFileURL} from 'node:url';

const origin='https://sandbox.api.pagseguro.com';
const id=(v,p)=>typeof v==='string'&&new RegExp(`^${p}_[A-Z0-9-]{8,80}$`).test(v);
const fail=code=>{throw Error(code);};
const linkId=(links,rel,prefix)=>{
 const href=links?.find?.(x=>x?.rel===rel&&x?.type==='GET'&&typeof x?.href==='string')?.href;
 if(!href)return null;
 try{const u=new URL(href);if(u.origin!==origin)return null;const v=u.pathname.split('/').filter(Boolean).at(-1);return id(v,prefix)?v:null;}catch{return null;}
};

// The sandbox fixture has exactly two receivers. Matching the aggregate is
// insufficient: the original platform and seller must each be reversed in full.
function boundReceivers(split,splitId,primaryAccountId,sellerAccountId){
 const list=split?.receivers;
 if(split?.id!==splitId||!Array.isArray(list)||list.length!==2)return null;
 const primary=list.find(item=>item?.account?.id===primaryAccountId);
 const seller=list.find(item=>item?.account?.id===sellerAccountId);
 if(primary?.amount?.value!==100||seller?.amount?.value!==900)return null;
 return {primary,seller};
}

function refundMatches(order,split,{orderId,reference,chargeId,splitId,primaryAccountId,sellerAccountId}){
 if(order?.id!==orderId||order.reference_id!==reference||
    !Array.isArray(order.charges)||order.charges.length!==1)return false;
 const [charge]=order.charges;
 if(charge?.id!==chargeId||charge.status!=='CANCELED'||charge.amount?.currency!=='BRL'||
    charge.amount.value!==1000||charge.amount.summary?.refunded!==1000||
    !Array.isArray(charge.links)||charge.links.filter(item=>item?.rel==='SPLIT').length!==1||
    linkId(charge.links,'SPLIT','SPLI')!==splitId)return false;
 const pair=boundReceivers(split,splitId,primaryAccountId,sellerAccountId);
 return pair!==null&&pair.primary.amount.refunded===100&&pair.seller.amount.refunded===900;
}

export async function runPagBankConnectCustody({
 token,clientId,clientSecret,primaryAccountId,sellerEmail,fetchImpl=fetch,
 mode='connect',runKey='fixture'
}={}){
 let stage='configuration';
 const proof={ok:false,stage,mode,connectAuthorized:false,sellerIsolated:false,custodyHeld:false,custodyReleased:false,refundReconciled:false,independentSettlementVerified:false,chargebackProven:false,realMoneyMoved:false,supabaseChanged:false};
 try{
  if(!['connect','custody-release','custody-refund','inspect'].includes(mode))fail('invalid_mode');
  if(typeof token!=='string'||token.length<16||/\s/.test(token))fail('sandbox_token_required');
  if(typeof clientId!=='string'||clientId.length<8||clientId.length>256||/\s/.test(clientId))fail('connect_client_id_required');
  if(typeof clientSecret!=='string'||clientSecret.length<8||clientSecret.length>512||/\s/.test(clientSecret))fail('connect_client_secret_required');
  if(!id(primaryAccountId,'ACCO'))fail('primary_account_id_required');
  if(typeof sellerEmail!=='string'||sellerEmail.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sellerEmail))fail('seller_email_required');
  if(!/^[A-Za-z0-9._-]{1,80}$/.test(runKey))fail('invalid_run_key');

  async function request(method,path,body,{delegatedToken}={}){
   if(!path.startsWith('/')||path.includes('..'))fail('invalid_path');
   let response;
   const headers={accept:'application/json','content-type':'application/json','x-api-version':'1.0',Authorization:`Bearer ${token}`};
   if(path.startsWith('/oauth2/')){headers.X_CLIENT_ID=clientId;headers.X_CLIENT_SECRET=clientSecret;}
   if(delegatedToken)headers['x-client-token']=delegatedToken;
   try{response=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='GET'?15000:65000),headers,...(body===undefined?{}:{body:JSON.stringify(body)})});}
   catch{fail('request_outcome_unknown');}
   if(!response?.ok)fail(`http_${Number.isInteger(response?.status)?response.status:0}`);
   if(response.status===204)return null;
   const text=await response.text();if(!text)return null;
   try{return JSON.parse(text);}catch{fail('invalid_response');}
  }

  stage='connect_sms_authorization';
  const authorization=await request('POST','/oauth2/authorize/sms',{bank_branch:'0001',account_number:'00000000-1'});
  const authorizationId=authorization?.authorization_id??authorization?.id;
  if(!id(authorizationId,'ASMS'))fail('authorization_id_missing');
  stage='connect_token_exchange';
  const delegated=await request('POST','/oauth2/token',{grant_type:'sms',sms_code:'123456',email:sellerEmail,authorization_id:authorizationId});
  const delegatedToken=delegated?.access_token;
  const sellerAccountId=delegated?.account_id??delegated?.account?.id;
  if(typeof delegatedToken!=='string'||delegatedToken.length<16||delegatedToken===token)fail('delegated_token_missing');
  if(!id(sellerAccountId,'ACCO'))fail('seller_account_id_missing');
  if(sellerAccountId===primaryAccountId)fail('seller_not_isolated');
  // The Connect token response is the authoritative binding between the
  // delegated token and the seller account. PagBank Sandbox rejects the
  // generic /accounts/{id} readback for this delegated scope with HTTP 403,
  // so isolation is proven without requesting a scope the app does not own.
  stage='seller_binding';
  proof.connectAuthorized=true;proof.sellerIsolated=true;
  if(mode==='connect')return {...proof,ok:true,stage:'connect_reconciled',code:'sandbox_connect_mock_authorized_and_isolated'};
  if(mode==='inspect')return {...proof,ok:true,stage:'inspect_connect_only',code:'no_persisted_transaction_ids'};

  const reference=`fc-pagbank-${mode}-${runKey}`;
  stage='order_create';
  const order=await request('POST','/orders',{
   reference_id:reference,
   customer:{name:'FraldaCycle Comprador Sandbox',email:'comprador@sandbox.pagseguro.com.br',tax_id:'12345678909',phones:[{country:'55',area:'11',number:'999999999',type:'MOBILE'}]},
   items:[{reference_id:`${reference}-item`,name:'Fralda ficticia Sandbox',quantity:1,unit_amount:1000}],
   charges:[{reference_id:`${reference}-charge`,description:'FraldaCycle homologacao ficticia',amount:{value:1000,currency:'BRL'},payment_method:{type:'CREDIT_CARD',installments:1,capture:true,card:{number:'5240082975622454',exp_month:'12',exp_year:'2030',security_code:'123',holder:{name:'FraldaCycle Sandbox',tax_id:'12345678909'}}},splits:{method:'FIXED',receivers:[{account:{id:primaryAccountId},amount:{value:100},reason:'FraldaCycle operacao Sandbox',configurations:{custody:{apply:false}}},{account:{id:sellerAccountId},amount:{value:900},reason:'Vendedor ficticio Sandbox',configurations:{custody:{apply:true}}}]}}]
  });
  const orderId=order?.id,charge=order?.charges?.[0],chargeId=charge?.id;
  const splitId=linkId(charge?.links,'SPLIT','SPLI');
  if(!id(orderId,'ORDE')||!id(chargeId,'CHAR')||!splitId)fail('order_identifiers_missing');
  stage='custody_readback';
  let split=await request('GET',`/splits/${encodeURIComponent(splitId)}`);
  const pair=boundReceivers(split,splitId,primaryAccountId,sellerAccountId);
  if(!pair)fail('split_amount_mismatch');
  const sellerReceiver=pair.seller;
  if(sellerReceiver?.configurations?.custody?.status!=='HELD'||sellerReceiver?.configurations?.custody?.release?.released_at!=null)fail('custody_not_held');
  proof.custodyHeld=true;

  if(mode==='custody-release'){
   stage='custody_release';
   await request('POST',`/splits/${encodeURIComponent(splitId)}/custody/release`,{receivers:[{account:{id:sellerAccountId}}]});
   stage='release_readback';
   split=await request('GET',`/splits/${encodeURIComponent(splitId)}`);
   const released=boundReceivers(split,splitId,primaryAccountId,sellerAccountId)?.seller.configurations?.custody;
   if(released?.status!=='RELEASED'||typeof released?.release?.released_at!=='string')fail('custody_not_released');
   proof.custodyReleased=true;
   return {...proof,ok:true,stage:'final_reconciliation',code:'sandbox_split_custody_released',amountCents:1000,primaryCents:100,sellerCents:900,receiverCount:2};
  }

  stage='charge_cancel';
  await request('POST',`/charges/${encodeURIComponent(chargeId)}/cancel`,{amount:{value:1000}});
  stage='refund_readback';
  const finalOrder=await request('GET',`/orders/${encodeURIComponent(orderId)}`);
  split=await request('GET',`/splits/${encodeURIComponent(splitId)}`);
  if(!refundMatches(finalOrder,split,{orderId,reference,chargeId,splitId,primaryAccountId,sellerAccountId}))
   fail('refund_not_reconciled');
  proof.refundReconciled=true;
  return {...proof,ok:true,stage:'final_reconciliation',code:'sandbox_held_split_refunded',amountCents:1000,refundedCents:1000,primaryRefundedCents:100,sellerRefundedCents:900,receiverCount:2};
 }catch(error){
  const code=String(error?.message||'unexpected_failure');
  return {...proof,stage,code:/^(invalid_mode|sandbox_token_required|connect_client_id_required|connect_client_secret_required|primary_account_id_required|seller_email_required|invalid_run_key|invalid_path|request_outcome_unknown|invalid_response|http_[0-9]{1,3}|authorization_id_missing|delegated_token_missing|seller_account_id_missing|seller_not_isolated|order_identifiers_missing|split_amount_mismatch|custody_not_held|custody_not_released|refund_not_reconciled)$/.test(code)?code:'unexpected_failure'};
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await runPagBankConnectCustody({token:process.env.PAGBANK_SANDBOX_TOKEN,clientId:process.env.PAGBANK_CONNECT_CLIENT_ID,clientSecret:process.env.PAGBANK_CONNECT_CLIENT_SECRET,primaryAccountId:process.env.PAGBANK_CONNECT_PRIMARY_ACCOUNT_ID,sellerEmail:process.env.PAGBANK_CONNECT_SELLER_EMAIL,mode:process.env.FC_PAGBANK_MODE||'connect',runKey:process.env.GITHUB_RUN_ID||'manual'});
 console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;
}
