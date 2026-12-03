import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,appendFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const repo='bonecodesign/FRALDAScycle',envName='asaas-sandbox';
const name='FC_SELLER_CUSTODY_PROBE',finalName='ASAAS_SANDBOX_SELLER_API_KEY';
const scope=['--repo',repo,'--env',envName];
const fail=code=>{throw Error(code);};
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const synthetic=v=>typeof v==='string'&&/^FC528_SYNTHETIC_[a-f0-9]{64}$/.test(v);
const timestamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v);
const digest=v=>createHash('sha256').update(v,'utf8').digest('hex');
export function verifyProbe(value,expected){
 if(!synthetic(value)||!hex(expected)||!timingSafeEqual(Buffer.from(digest(value),'hex'),Buffer.from(expected,'hex')))fail('probe_mismatch');
 return true;
}
function inventory(gh){
 const pages=JSON.parse(gh(['api','--hostname','github.com','--paginate','--slurp','repos/'+repo+'/environments/'+envName+'/secrets?per_page=100']));
 if(!Array.isArray(pages)||!pages.length||pages.some(p=>!Array.isArray(p.secrets)||!Number.isSafeInteger(p.total_count)))fail('inventory_invalid');
 const rows=pages.flatMap(p=>p.secrets);
 if(pages.some(p=>p.total_count!==rows.length)||rows.some(r=>typeof r.name!=='string')||new Set(rows.map(r=>r.name)).size!==rows.length)fail('inventory_invalid');
 return rows;
}
export function writeProbe(gh,make=()=> 'FC528_SYNTHETIC_'+randomBytes(32).toString('hex')){
 const rows=inventory(gh);
 if(rows.some(r=>[name,finalName].includes(r.name)))fail('target_already_exists');
 const value=make();if(!synthetic(value))fail('invalid_fixture');
 // No retries: a failed or interrupted PUT is an uncertain outcome.
 gh(['secret','set',name,...scope],value);
 const row=inventory(gh).find(r=>r.name===name);
 if(!row||!timestamp(row.updated_at))fail('write_unproven');
 return {digest:digest(value),updatedAt:row.updated_at};
}
export function cleanupProbe(gh,value,expected,updatedAt){
 verifyProbe(value,expected);
 if(!timestamp(updatedAt))fail('metadata_mismatch');
 const row=inventory(gh).find(r=>r.name===name);
 if(!row||row.updated_at!==updatedAt)fail('metadata_mismatch');
 gh(['secret','delete',name,...scope]);
 if(inventory(gh).some(r=>r.name===name))fail('cleanup_unproven');
 return true;
}
function withGh(fn){
 const token=process.env.GH_TOKEN;
 if(typeof token!=='string'||!/^github_pat_[A-Za-z0-9_]{20,255}$/.test(token))fail('writer_required');
 const dir=mkdtempSync(join(tmpdir(),'fc528-gh-'));
 try{
  const gh=(args,input)=>{
   const r=spawnSync('gh',args,{input,encoding:'utf8',timeout:30000,maxBuffer:1024*1024,env:{PATH:process.env.PATH,HOME:process.env.HOME,GH_TOKEN:token,GH_HOST:'github.com',GH_CONFIG_DIR:dir,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1',GH_NO_EXTENSION_UPDATE_NOTIFIER:'1'}});
   if(r.error||r.status!==0)fail('github_operation_uncertain');
   return r.stdout;
  };
  return fn(gh);
 }finally{rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_ACTOR!=='bonecodesign'||process.env.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||process.env.GITHUB_RUN_ATTEMPT!=='1')fail('execution_rejected');
  const mode=process.argv[2];
  if(mode==='write'){
   if(!process.env.GITHUB_OUTPUT)fail('output_missing');
   const proof=withGh(gh=>writeProbe(gh));
   appendFileSync(process.env.GITHUB_OUTPUT,'digest='+proof.digest+'\nupdated_at='+proof.updatedAt+'\n');
   console.log('FC528_SYNTHETIC_WRITE_OK');
  }else if(mode==='verify'){
   verifyProbe(process.env.FC_PROBE_VALUE,process.env.FC_PROBE_DIGEST);
   console.log('FC528_INDEPENDENT_JOB_READ_OK');
  }else if(mode==='cleanup'){
   withGh(gh=>cleanupProbe(gh,process.env.FC_PROBE_VALUE,process.env.FC_PROBE_DIGEST,process.env.FC_PROBE_UPDATED_AT));
   console.log('FC528_SYNTHETIC_CLEANUP_OK');
  }else fail('mode_rejected');
 }catch(e){
  const safe=/^(probe_mismatch|inventory_invalid|target_already_exists|invalid_fixture|write_unproven|metadata_mismatch|cleanup_unproven|writer_required|github_operation_uncertain|execution_rejected|output_missing|mode_rejected)$/;
  console.error('FC528_STOP_'+(safe.test(e?.message??'')?e.message:'unexpected_failure'));
  process.exitCode=1;
 }
}
