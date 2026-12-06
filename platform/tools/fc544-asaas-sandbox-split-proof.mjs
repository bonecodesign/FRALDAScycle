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
    if(create)fail('one_shot_creation_disabled');
    const request=async(method,path)=>{
      if(method!=='GET')fail('one_shot_creation_disabled');
      let res;
      try{res=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-FC544/1.0',access_token:apiKey},});}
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
    stage='readback';
    const p=await request('GET','/payments/'+encodeURIComponent(id));
    const observed={id:p?.id===id,customer:p?.customer===c.id,reference:p?.externalReference===reference,billing:p?.billingType==='PIX',gross:cents(p?.value)===10000,notDeleted:p?.deleted!==true};
    if(!Object.values(observed).every(Boolean))return {ok:false,stage,code:'payment_mismatch',observed,created,postAttempted,financialTransitionAllowed:false,paymentConfirmationAllowed:false};
    stage='split_inventory';
    const splits=await inventory('/payments/splits/paid?paymentId='+encodeURIComponent(id)+'&limit=100&offset=0');
    if(splits.length!==1)return {ok:false,stage,code:'split_mismatch',splitCount:splits.length,created,postAttempted,financialTransitionAllowed:false,paymentConfirmationAllowed:false};
    const split=splits[0];
    const splitChecks={id:idOk(split?.id),payment:split?.payment?.id===id,reference:split?.payment?.externalReference==null||split.payment.externalReference===reference,wallet:split?.walletId===wallet,fixed:cents(split?.fixedValue)===9101,percentage:split?.percentualValue==null||split.percentualValue===0};
    if(!Object.values(splitChecks).every(Boolean))return {ok:false,stage,code:'split_mismatch',splitChecks,created,postAttempted,financialTransitionAllowed:false,paymentConfirmationAllowed:false};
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

/* FC-544: one authorized confirmation of the already verified Sandbox payment.
 * Subsequent invocations are GET-only. No payment creation, PUT or transfer. */
const approvedPaymentHash='9e8a0816ec9b5af4e045279aeba45332e0c11d6c15eb1f728153f0ead0bc8551';
const approvedSplitHash='af4ca64b8afd308ca477d06de5681973cf7270dddf517e6de90e6d1499647bd7';
export async function confirmExistingSplit({apiKey,fetchImpl=fetch,confirmation,runNumber,runAttempt,expectedPaymentHash=approvedPaymentHash,expectedSplitHash=approvedSplitHash}={}){
  let stage='authentication',confirmationAttempted=false;
  const outcome=extra=>({stage,confirmationAttempted,created:false,financialTransitionAllowed:false,...extra});
  try{
    if(typeof apiKey!=='string'||!/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(apiKey))fail('sandbox_key_required');
    const confirm=confirmation==='CONFIRMAR_PAGAMENTO_FC544_SANDBOX';
    if(!confirm&&confirmation!=='CONSULTAR_FC544_SANDBOX')fail('unapproved_mode');
    if(confirm&&(fetchImpl===fetch||runNumber!=='5'||runAttempt!=='1'))fail('one_shot_guard');
    if(fetchImpl===fetch&&(expectedPaymentHash!==approvedPaymentHash||expectedSplitHash!==approvedSplitHash))fail('binding_mismatch');
    let permittedPath=null;
    const request=async(method,path)=>{
      if(method!=='GET'&&(method!=='POST'||!confirm||!permittedPath||path!==permittedPath||confirmationAttempted))fail('write_forbidden');
      if(method==='POST')confirmationAttempted=true;
      let res;
      try{res=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='POST'?30000:10000),headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-FC544/2.0',access_token:apiKey}})}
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
    if(found.length!==1||found[0]?.externalReference!==reference||!idOk(found[0]?.id,'pay_')||hash(found[0].id)!==expectedPaymentHash)fail('binding_mismatch');
    const id=found[0].id,path='/payments/'+encodeURIComponent(id),leanPath='/lean'+path;
    const paidPath='/payments/splits/paid?paymentId='+encodeURIComponent(id)+'&limit=100&offset=0';
    const inspect=async()=>{
      const full=await request('GET',path),lean=await request('GET',leanPath),paid=await inventory(paidPath);
      if(full?.id!==id||lean?.id!==id||full.customer!==c.id||full.externalReference!==reference||full.billingType!=='PIX'||full.description!==description||full.deleted===true||full.postalService===true||cents(full.value)!==10000||cents(full.netValue)!==9901||typeof full.dueDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(full.dueDate))fail('payment_mismatch');
      const embedded=[full.split,lean.split];
      if(embedded.some(v=>v!=null&&!Array.isArray(v)))fail('split_mismatch');
      const groups=[...embedded.filter(Array.isArray),paid];
      const matching=s=>idOk(s?.id)&&hash(s.id)===expectedSplitHash&&s.walletId===wallet&&cents(s.fixedValue)===9101&&(s.percentualValue==null||s.percentualValue===0)&&['PENDING','AWAITING_CREDIT','DONE'].includes(s.status)&&(s.totalValue==null||cents(s.totalValue)===9101);
      if(groups.some(g=>g.length>1||g.some(s=>!matching(s)))||paid.some(s=>s.payment?.id!==id||(s.payment?.externalReference!=null&&s.payment.externalReference!==reference)))fail('split_mismatch');
      const all=groups.flat();
      if(!all.length)fail('split_mismatch');
      const pending=full.status==='PENDING'&&all.every(s=>s.status==='PENDING');
      const confirmed=['CONFIRMED','RECEIVED'].includes(full.status);
      let directVerified=false;
      // A completed embedded split with an empty paid inventory needs a
      // separate provider record. Never infer settlement from the embedded status alone.
      if(!confirm&&full.status==='RECEIVED'&&paid.length===0&&all.every(s=>s.status==='DONE')){
        stage='individual_split';
        const direct=await request('GET','/payments/splits/paid/'+encodeURIComponent(all[0].id));
        if(!matching(direct)||direct.payment?.id!==id||(direct.payment?.externalReference!=null&&direct.payment.externalReference!==reference)||direct.status!=='DONE')fail('individual_split_mismatch');
        directVerified=true;
      }
      const settled=full.status==='RECEIVED'&&((paid.length===1&&paid[0].status==='DONE')||directVerified);
      if(!pending&&!confirmed)fail('unexpected_status');
      return {pending,confirmed,settled,dueDate:full.dueDate,paymentStatus:full.status,splitStatus:paid[0]?.status??all[0].status,paidCount:paid.length,directVerified};
    };
    const proof=v=>outcome({ok:v.settled,code:v.settled?'split_settlement_observed':v.confirmed?'payment_confirmed_split_pending':'split_configured_pending_payment',paymentStatus:v.paymentStatus,splitStatus:v.splitStatus,paidCount:v.paidCount,directVerified:v.directVerified,listDivergence:v.directVerified&&v.paidCount===0,grossCents:10000,netCents:9901,splitFixedCents:9101,platformResidualCents:800,settlementObserved:v.settled,paymentIdSha256:expectedPaymentHash,splitIdSha256:expectedSplitHash});
    stage='preflight';
    const before=await inspect();
    if(!confirm||before.confirmed)return proof(before);
    if(!before.pending)fail('unexpected_status');
    const recheck=await inspect();
    if(!recheck.pending||recheck.dueDate!==before.dueDate)fail('preflight_changed');
    stage='confirm';
    permittedPath='/sandbox/payment/'+encodeURIComponent(id)+'/confirm';
    const response=await request('POST',permittedPath);
    permittedPath=null;
    if(response?.id!==id)fail('confirmation_identity_mismatch');
    stage='verify';
    const after=await inspect();
    if(after.dueDate!==before.dueDate)fail('post_confirmation_changed');
    return proof(after);
  }catch(e){
    const allowed=/^(sandbox_key_required|unapproved_mode|one_shot_guard|binding_mismatch|write_forbidden|request_outcome_unknown|http_\d+|invalid_response|inventory_incomplete|customer_mismatch|seller_mismatch|wallet_ambiguous|payment_mismatch|split_mismatch|individual_split_mismatch|unexpected_status|preflight_changed|confirmation_identity_mismatch|post_confirmation_changed)$/;
    return outcome({ok:false,code:allowed.test(e?.message??'')?e.message:'unexpected_failure'});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await confirmExistingSplit({apiKey:process.env.ASAAS_SANDBOX_API_KEY,confirmation:'CONSULTAR_FC544_SANDBOX'});
  console.log(JSON.stringify(proof));if(!proof.ok)process.exitCode=1;
}
