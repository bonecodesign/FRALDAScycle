import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const origin = 'https://api-sandbox.asaas.com/v3';
const reference = 'fraldacycle-fc542-webhook-transfer-v1';
const email = 'fraldacycle.fc530.seller.r2@example.com';
const events = ['TRANSFER_PENDING','TRANSFER_DONE','TRANSFER_FAILED','TRANSFER_CANCELLED','PAYMENT_REFUNDED'];
const expectedUrl = 'https://urbrtnenrsjvgqjhfhdj.supabase.co/functions/v1/asaas-sandbox-webhook';
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{3,128}$/.test(value);
const fail = code => { throw Error(code); };
const digest = value => createHash('sha256').update(value).digest('hex');

export async function runWebhookTransfer({apiKey, fetchImpl=fetch, create=false, runNumber, runAttempt}={}) {
  let stage='authentication';
  try {
    if (typeof apiKey!=='string' || !/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(apiKey)) fail('sandbox_key_required');
    if (create && (runNumber!=='1' || runAttempt!=='1')) fail('one_shot_creation_disabled');
    const request=async(method,path,body)=>{
      let response;
      try {
        response=await fetchImpl(origin+path,{method,redirect:'error',signal:AbortSignal.timeout(method==='POST'?30000:10000),
          headers:{accept:'application/json','content-type':'application/json','user-agent':'FraldaCycle-FC542/1.0',access_token:apiKey},
          ...(body===undefined?{}:{body:JSON.stringify(body)})});
      } catch { fail('request_outcome_unknown'); }
      if (!response?.ok) fail('http_'+(Number.isInteger(response?.status)?response.status:0));
      try {return await response.json();} catch {fail('invalid_response');}
    };
    const inventory=async(path)=>{
      const result=await request('GET',path);
      if(!Array.isArray(result?.data)||result.hasMore!==false) fail('inventory_incomplete');
      return result.data;
    };
    stage='lookup';
    // Fixed lower bound precedes the first possible execution; never use the current date.
    const records=await inventory('/transfers?dateCreated[ge]=2026-12-05&type=ASAAS_ACCOUNT&limit=100&offset=0');
    const matches=records.filter(x=>x?.externalReference===reference);
    if(matches.length>1) fail('ambiguous_reference');
    let transfer=matches[0], created=false;
    if(!transfer){
      if(!create) fail('transfer_not_found_readonly');
      stage='webhook_preflight';
      const hooks=await inventory('/webhooks?limit=100&offset=0');
      const exact=hooks.filter(h=>h?.name==='FraldaCycle Sandbox Refund'&&h.url===expectedUrl);
      if(exact.length!==1||exact[0].enabled!==true||exact[0].interrupted!==false||!Array.isArray(exact[0].events)||!events.every(e=>exact[0].events.includes(e))) fail('webhook_not_ready');
      stage='destination';
      const accounts=await inventory('/accounts?limit=100&offset=0');
      const sellers=accounts.filter(a=>a?.email===email&&validId(a.walletId));
      if(sellers.length!==1) fail('destination_unavailable');
      stage='balance';
      const balance=await request('GET','/finance/balance');
      if(!Number.isFinite(balance?.balance)||balance.balance<1) fail('insufficient_sandbox_balance');
      stage='create';
      transfer=await request('POST','/transfers/',{value:1,walletId:sellers[0].walletId,externalReference:reference});
      created=true;
    }
    if(!validId(transfer?.id)) fail('invalid_transfer_id');
    const id=transfer.id;
    stage='readback';
    transfer=await request('GET','/transfers/'+encodeURIComponent(id));
    if(transfer?.id!==id||transfer.externalReference!==reference||transfer.value!==1||transfer.operationType!=='INTERNAL') fail('transfer_mismatch');
    const status=transfer.status;
    if(!['DONE','PENDING','SCHEDULED','BANK_PROCESSING','BLOCKED','FAILED','CANCELLED'].includes(status)) fail('status_unknown');
    return {ok:!['FAILED','CANCELLED'].includes(status),created,status,terminal: ['DONE','FAILED','CANCELLED'].includes(status),transferIdSha256:digest(id),financialTransitionAllowed:false};
  } catch(error) {
    const allowed=/^(sandbox_key_required|one_shot_creation_disabled|request_outcome_unknown|http_\d+|invalid_response|inventory_incomplete|ambiguous_reference|transfer_not_found_readonly|webhook_not_ready|destination_unavailable|insufficient_sandbox_balance|invalid_transfer_id|transfer_mismatch|status_unknown)$/;
    return {ok:false,stage,code:allowed.test(error?.message??'')?error.message:'unexpected_failure',financialTransitionAllowed:false};
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await runWebhookTransfer({apiKey:process.env.ASAAS_SANDBOX_API_KEY,create:process.env.FC542_MODE==='create',runNumber:process.env.GITHUB_RUN_NUMBER,runAttempt:process.env.GITHUB_RUN_ATTEMPT});
  console.log(JSON.stringify(proof));
  if(!proof.ok) process.exitCode=1;
}
