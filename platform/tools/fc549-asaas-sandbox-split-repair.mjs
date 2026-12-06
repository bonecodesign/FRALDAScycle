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
export async function repairExistingSplit({apiKey,fetchImpl=fetch,confirmation,runNumber,runAttempt}={}){
  let stage='authentication',putAttempted=false,updated=false; const outcome=extra=>({stage,putAttempted,updated,created:false,postAttempted:false,financialTransitionAllowed:false,paymentConfirmationAllowed:false,...extra});
  try{
    if(typeof apiKey!=='string'||!/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(apiKey))fail('sandbox_key_required');
    if(confirmation!=='CONFIRMAR_FC549_AJUSTE_SPLIT_SANDBOX'||runNumber!=='1'||runAttempt!=='1')fail('one_shot_guard');
    let permittedPath=null,permittedWallet=null;
    const request=async(method,path)=>{
      if(method!=='GET'&&(method!=='PUT'||path!==permittedPath||!permittedWallet||putAttempted))fail('write_forbidden');
      const body=method==='PUT'?JSON.stringify({split:[{walletId:permittedWallet,fixedValue:91.01}]}):undefined;
      if(method==='PUT')putAttempted=true;
      let res;
      try{res=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='PUT'?30000:10000),headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-FC544/1.0',access_token:apiKey},...(body===undefined?{}:{body})});}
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
    if(!payment)fail('payment_not_found_readonly');
    if(!idOk(payment?.id,'pay_'))fail('invalid_payment_id');
    const id=payment.id;
    const path='/payments/'+encodeURIComponent(id), leanPath='/lean'+path;
    const inventoryPath='/payments/splits/paid?paymentId='+encodeURIComponent(id)+'&limit=100&offset=0';
    const inspect=async()=>{
      const full=await request('GET',path), lean=await request('GET',leanPath), paid=await inventory(inventoryPath);
      const checks={identity:full?.id===id&&lean?.id===id&&full.customer===c.id&&full.externalReference===reference&&full.billingType==='PIX'&&full.description===description&&full.deleted!==true&&full.postalService!==true,gross:cents(full?.value)===10000,net:cents(full?.netValue)===9901,pending:full?.status==='PENDING',due:typeof full?.dueDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(full.dueDate)};
      if(!Object.values(checks).every(Boolean))return {checks,state:'blocked'};
      const embedded=[full.split,lean.split];
      if(embedded.some(v=>v!=null&&!Array.isArray(v)))return {checks,state:'blocked'};
      const groups=[...embedded.filter(Array.isArray),paid];
      const matching=s=>idOk(s?.id)&&s.walletId===wallet&&cents(s.fixedValue)===9101&&(s.percentualValue==null||s.percentualValue===0)&&s.status==='PENDING';
      if(groups.some(g=>g.length>1||g.some(s=>!matching(s)))||paid.some(s=>s.payment?.id!==id||s.payment?.externalReference!=null&&s.payment.externalReference!==reference))return {checks,state:'blocked'};
      const ids=new Set(groups.flat().map(s=>s.id));
      if(ids.size>1)return {checks,state:'blocked'};
      const state=ids.size===1?'configured':'absent';
      return {checks,state,dueDate:full.dueDate,splitId:[...ids][0],embeddedCount:embedded.filter(Array.isArray).reduce((n,g)=>n+g.length,0),paidCount:paid.length};
    };
    stage='preflight';
    const before=await inspect();
    if(before.state==='blocked')return outcome({ok:false,code:'preflight_blocked',checks:before.checks});
    const proof=(v,code)=>outcome({ok:true,code,grossCents:10000,netCents:9901,splitFixedCents:9101,platformResidualCents:800,paymentStatus:'PENDING',splitStatus:'PENDING',paymentIdSha256:hash(id),splitIdSha256:hash(v.splitId),embeddedCount:v.embeddedCount,paidCount:v.paidCount});
    if(before.state==='configured')return proof(before,'already_configured_no_write');
    // All three documented readbacks agree there is no visible split; require unchanged full identity again immediately before PUT.
    const recheck=await inspect();
    if(recheck.state!=='absent'||recheck.dueDate!==before.dueDate)return outcome({ok:false,code:'preflight_changed',checks:recheck.checks});
    stage='update';
    permittedPath=leanPath;permittedWallet=wallet;
    const response=await request('PUT',leanPath);
    updated=true;
    permittedPath=null;permittedWallet=null;
    if(response?.id!==id)fail('update_identity_mismatch');
    stage='verify';
    const after=await inspect();
    if(after.state!=='configured'||after.dueDate!==before.dueDate)return outcome({ok:false,code:'post_update_unproven',checks:after.checks,observedState:after.state});
    return proof(after,'split_updated_and_observed');
  }catch(e){
    const allowed=/^(sandbox_key_required|one_shot_guard|write_forbidden|request_outcome_unknown|http_\d+|invalid_response|inventory_incomplete|customer_mismatch|seller_mismatch|wallet_ambiguous|reference_ambiguous|payment_not_found_readonly|invalid_payment_id|update_identity_mismatch)$/;
    return outcome({ok:false,code:allowed.test(e?.message??'')?e.message:'unexpected_failure'});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await repairExistingSplit({apiKey:process.env.ASAAS_SANDBOX_API_KEY,confirmation:process.env.FC549_CONFIRMATION,runNumber:process.env.GITHUB_RUN_NUMBER,runAttempt:process.env.GITHUB_RUN_ATTEMPT});
  console.log(JSON.stringify(proof));if(!proof.ok)process.exitCode=1;
}
