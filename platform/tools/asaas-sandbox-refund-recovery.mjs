import {pathToFileURL} from 'node:url';
import {runSandboxRefund} from './asaas-sandbox-refund.mjs';
export async function runSandboxRefundRecovery({apiKey,fetchImpl=fetch,allowFunding=false,now=new Date()}={}){
  return runSandboxRefund({apiKey,fetchImpl,now,allowRefund:allowFunding===true,recoveryMode:allowFunding===true?'fund':'read'});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const proof=await runSandboxRefundRecovery({apiKey:process.env.ASAAS_SANDBOX_API_KEY,allowFunding:process.env.FC_RECOVERY_MODE==='fund'});
  console.log(JSON.stringify(proof));
  if(!proof.ok)process.exitCode=1;
}
