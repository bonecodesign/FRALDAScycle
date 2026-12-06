import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const origin='https://api-sandbox.asaas.com/v3';
const reference='fraldacycle-fc544-synthetic-split-v1';
const customerRef='fraldacycle-fc492-synthetic-customer-v1';
const sellerEmail='fraldacycle.fc530.seller.r2@example.com';
const description='FraldaCycle FC544 split ficticio exclusivo Sandbox';
const idOk=(v,p='')=>typeof v==='string'&&v.startsWith(p)&&/^[A-Za-z0-9_-]{3,128}$/.test(v);
const fail=code=>{throw Error(code)};
const hash=v=>createHash('sha256').update(v).digest('hex');
const cents=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v*100-Math.round(v*100))<1e-6?Math.round(v*100):null;
export async function runSplitProof({apiKey,fetchImpl=fetch,create=false,runNumber,runAttempt,now=new Date()}={}){
  let stage='authentication',created=false,postAttempted=false;
  try{
    if(typeof apiKey!=='string'||!/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(apiKey))fail('sandbox_key_required');
    // Run 1 (47589343378) ended before POST in read-only mode. Only run 2 attempt 1 may create.
    if(create&&(runNumber!=='2'||runAttempt!=='1'))fail('one_shot_creation_disabled');
    const request=async(method,path,body)=>{
      let res;
      try{res=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='POST'?30000:10000),headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-FC544/1.0',access_token:apiKey},...(body===undefined?{}:{body:JSON.stringify(body)})});}
      catch{fail('request_outcome_unknown')}
      if(!res?.ok)fail('http_'+(Number.isInteger(res?.status)?res.status:0));
      try{return await res.json()}catch{fail('invalid_response')}
    };
    const inventory=async path=>{const x=await request('GET',path);if(!Array.isArray(x?.data)||x.hasMore!==false)fail('inventory_incomplete');return x.data};
    stage='customer';
    const customers=await inventory('/customers?externalReference='+encodeURIComponent(customerRef)+'&limit=2');
    const c=customers[0];
    if(customers.length!==1||!idOk(c?.id,'cus_')||c.externalReference!==customerRef||c.name!=='FraldaCycle Cliente Teste'||c.notificationDisabled!==true)fail('customer_mismatch');
    stage='seller';
    const accounts=await inventory('/accounts?limit=100&offset=0');
    const sellers=accounts.filter(a=>a?.email===sellerEmail);
    if(sellers.length!==1||!idOk(sellers[0]?.walletId))fail('seller_mismatch');
    const wallet=sellers[0].walletId;
    if(accounts.filter(a=>a?.walletId===wallet).length!==1)fail('wallet_ambiguous');
    stage='lookup';
    const found=await inventory('/payments?externalReference='+encodeURIComponent(reference)+'&limit=2');
    if(found.length>1||found.some(p=>p?.externalReference!==reference))fail('reference_ambiguous');
    let payment=found[0];
    if(!payment){
      if(!create)fail('payment_not_found_readonly');
      stage='create';
      const due=new Date(now.getTime()+7*86400000).toISOString().slice(0,10);
      postAttempted=true;
      payment=await request('POST','/payments',{customer:c.id,billingType:'PIX',value:100,dueDate:due,description,externalReference:reference,postalService:false,split:[{walletId:wallet,fixedValue:91.01}]});
      created=true;
    }
    if(!idOk(payment?.id,'pay_'))fail('invalid_payment_id');
    const id=payment.id;
    stage='readback';
    const p=await request('GET','/lean/payments/'+encodeURIComponent(id));
    if(p?.id!==id||p.customer!==c.id||p.externalReference!==reference||p.billingType!=='PIX'||cents(p.value)!==10000||p.deleted===true)fail('payment_mismatch');
    if(!Array.isArray(p.split)||p.split.length!==1)fail('split_mismatch');
    const split=p.split[0];
    if(!idOk(split?.id)||split.walletId!==wallet||cents(split.fixedValue)!==9101||(split.percentualValue!=null&&split.percentualValue!==0))fail('split_mismatch');
    const net=cents(p.netValue);
    const pending=p.status==='PENDING'&&split.status==='PENDING';
    const feeMatches=net===9901;
    const ok=pending&&feeMatches;
    return {ok,stage,code:ok?'split_configuration_observed':!feeMatches?'net_value_divergence':'unexpected_status',created,postAttempted,status:typeof p.status==='string'&&['PENDING','RECEIVED','CONFIRMED','OVERDUE','REFUNDED'].includes(p.status)?p.status:'OTHER',splitStatus:['PENDING','AWAITING_CREDIT','DONE','CANCELLED','REFUSED','REFUNDED'].includes(split.status)?split.status:'OTHER',grossCents:10000,netCents:net,splitFixedCents:9101,platformResidualCents:net===null?null:net-9101,paymentIdSha256:hash(id),splitIdSha256:hash(split.id),financialTransitionAllowed:false,paymentConfirmationAllowed:false};
  }catch(e){
    const allowed=/^(sandbox_key_required|one_shot_creation_disabled|request_outcome_unknown|http_\d+|invalid_response|inventory_incomplete|customer_mismatch|seller_mismatch|wallet_ambiguous|reference_ambiguous|payment_not_found_readonly|invalid_payment_id|payment_mismatch|split_mismatch)$/;
    return {ok:false,stage,code:allowed.test(e?.message??'')?e.message:'unexpected_failure',created,postAttempted,financialTransitionAllowed:false,paymentConfirmationAllowed:false};
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await runSplitProof({apiKey:process.env.ASAAS_SANDBOX_API_KEY,create:process.env.FC544_MODE==='create',runNumber:process.env.GITHUB_RUN_NUMBER,runAttempt:process.env.GITHUB_RUN_ATTEMPT});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
