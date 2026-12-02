import { pathToFileURL } from 'node:url';

const endpoint='https://api-sandbox.asaas.com/v3/myAccount/status/';
const result=(ok,code)=>Object.freeze({ok,code});

// Read-only connectivity proof. Never print provider bodies, account data or keys.
export async function probeAsaasSandbox({apiKey,fetchImpl=fetch}={}){
  if(typeof apiKey!=='string'||!/^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(apiKey))return result(false,'sandbox_key_required');
  try{
    const response=await fetchImpl(endpoint,{
      method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{accept:'application/json','user-agent':'FraldaCycle-sandbox-probe/1.0',access_token:apiKey},
    });
    if(response?.status===401||response?.status===403)return result(false,'authentication_rejected');
    if(!response?.ok)return result(false,'sandbox_http_error');
    const body=await response.json();
    if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.general!=='string'||!body.general.trim())return result(false,'invalid_account_status');
    return result(true,'sandbox_authenticated');
  }catch{return result(false,'sandbox_unavailable');}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await probeAsaasSandbox({apiKey:process.env.ASAAS_SANDBOX_API_KEY});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
