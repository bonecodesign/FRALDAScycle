import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const repo='bonecodesign/FRALDAScycle', environment='asaas-sandbox';
const sellerEmail='fraldacycle.fc530.seller.r2@example.com';
const finalSecret='ASAAS_SANDBOX_SELLER_API_KEY';
const stop=code=>{throw Error(code);};
const safeError=e=>/^(execution_rejected|parent_key_missing|writer_required|inventory_unproven|target_exists|api_rejected|response_invalid|custody_failed)$/.test(e?.message??'')?e.message:'unexpected_failure';
const permissions=[{name:'ACCOUNT_INFO',scope:'READ'}];
const body=Object.freeze({name:'FraldaCycle Sandbox Seller FC530',email:sellerEmail,loginEmail:sellerEmail,cpfCnpj:'35381637000150',companyType:'MEI',taxRegime:'MEI',mobilePhone:'11993366906',incomeValue:25000,address:'Rua Fernando Orlandi',addressNumber:'544',province:'Jardim Pedra Branca',postalCode:'14079452',accessTokenConfig:{name:'fc530-seller-verification',permissions}});
const headers=key=>({'Content-Type':'application/json','access_token':key,'User-Agent':'FraldaCycle-FC530/1.0'});
const validKey=v=>typeof v==='string'&&v.length>20;
export const isSafeBody=b=>b?.accessTokenConfig?.permissions?.length===1&&b.accessTokenConfig.permissions[0].name==='ACCOUNT_INFO'&&b.accessTokenConfig.permissions[0].scope==='READ'&&b.email===sellerEmail;
async function inventory(key){
 let offset=0,all=[];
 for(let page=0;page<20;page++){
  const r=await fetch('https://api-sandbox.asaas.com/v3/accounts?limit=100&offset='+offset,{headers:headers(key)});
  if(!r.ok)stop('inventory_unproven');
  const j=await r.json(); if(!Array.isArray(j?.data)||typeof j.hasMore!=='boolean')stop('inventory_unproven');
  all=all.concat(j.data); if(!j.hasMore)return all; offset+=100;
 }
 stop('inventory_unproven');
}
function withGh(fn){
 const token=process.env.GH_TOKEN;if(!validKey(token))stop('writer_required');
 const dir=mkdtempSync(join(tmpdir(),'fc530-gh-'));
 try{const gh=(args,input)=>{const r=spawnSync('gh',args,{input,encoding:'utf8',timeout:30000,maxBuffer:1024*1024,env:{PATH:process.env.PATH,HOME:process.env.HOME,GH_TOKEN:token,GH_HOST:'github.com',GH_CONFIG_DIR:dir,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'}});if(r.error||r.status!==0)stop('custody_failed');return r.stdout;};return fn(gh);}finally{rmSync(dir,{recursive:true,force:true});}
}
export async function createOnce(parentKey,store){
 if(!validKey(parentKey))stop('parent_key_missing');
 const rows=await inventory(parentKey);
 if(rows.some(r=>r?.email===sellerEmail))stop('target_exists');
 const r=await fetch('https://api-sandbox.asaas.com/v3/accounts',{method:'POST',headers:headers(parentKey),body:JSON.stringify(body)});
 if(!r.ok)stop('api_rejected');
 const j=await r.json();if(!validKey(j?.apiKey)||typeof j?.id!=='string'||typeof j?.walletId!=='string')stop('response_invalid');
 store(j.apiKey);return true;
}
if(process.argv[1]?.endsWith('fc530-sandbox-create.mjs')){
 try{
  if(process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_ACTOR!=='bonecodesign'||process.env.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.FC530_CONFIRMATION!=='CRIAR_UNICA_SUBCONTA_SANDBOX_FC530')stop('execution_rejected');
  if(!isSafeBody(body))stop('execution_rejected');
  await createOnce(process.env.ASAAS_SANDBOX_API_KEY,key=>withGh(gh=>gh(['secret','set',finalSecret,'--repo',repo,'--env',environment],key)));
  console.log('FC530_CREATED_AND_CUSTODIED');
 }catch(e){console.error('FC530_STOP_'+safeError(e));process.exitCode=1;}
}