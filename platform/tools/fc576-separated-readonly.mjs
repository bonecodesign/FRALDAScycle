import {createHash,timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {reconcileExistingChargeback} from './fc575-chargeback-readonly-reconciliation.mjs';

const maxAge=86400;
const tokenPattern=/^v1:([0-9]{10}):([a-f0-9]{32}):1:([0-9]{1,4}):([01]):([a-f0-9]{64})$/;
const prefix='FraldaCycle:FC576:separated:';
const deny=code=>({ok:false,stage:'separated_configuration',code,evidenceMode:'separated_readonly',financialTransitionAllowed:false});
export function createSeparatedInboxMatcher(token,nowSeconds=Math.floor(Date.now()/1000)){
 const m=typeof token==='string'&&token.match(tokenPattern);
 if(!m||!Number.isSafeInteger(nowSeconds)||Number(m[1])>nowSeconds+60||nowSeconds-Number(m[1])>maxAge)throw Error('comparison_token_invalid');
 const context=token.slice(0,-65);
 const expected=Buffer.from(m[5],'hex');
 return async id=>{
  if(typeof id!=='string'||!/^pay_[A-Za-z0-9_-]{1,100}$/.test(id))throw Error('inbox_identity_not_proven');
  const actual=createHash('sha256').update(prefix+context+':'+id,'utf8').digest();
  if(!timingSafeEqual(expected,actual))throw Error('inbox_identity_not_proven');
  return {refundMatches:1,disputeMatches:Number(m[3]),reconciledRefundMatches:Number(m[4])};
 };
}
export async function runSeparatedReconciliation({env=process.env,fetchImpl=fetch,nowSeconds=Math.floor(Date.now()/1000)}={}){
 if(env.FC576_SEPARATED_APPROVAL!=='CONSULTAR_FC522_SEPARADO_READONLY'||env.NODE_ENV==='production'||env.PILOT_BH_ENABLED==='true')return deny('execution_not_authorized');
 let matchInbox;
 try{matchInbox=createSeparatedInboxMatcher(env.FC576_INBOX_COMPARISON,nowSeconds);}catch{return deny('comparison_token_invalid');}
 const proof=await reconcileExistingChargeback({apiKey:env.ASAAS_SANDBOX_API_KEY,fetchImpl,matchInbox});
 return {...proof,evidenceMode:'separated_readonly',directDatabaseSessionVerified:false,financialTransitionAllowed:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const r=await runSeparatedReconciliation();
  console.log(JSON.stringify(r));
  if(!r.ok)process.exitCode=1;
 }catch{
  console.error('FC576_SEPARATED_EXECUTION_FAILED');
  process.exitCode=1;
 }
}
