const repo='bonecodesign/FRALDAScycle';
const targetEmail='fraldacycle.fc530.seller@example.com';
const stop=code=>{throw Error(code);};
const safe=e=>/^(execution_rejected|parent_key_missing|inventory_unproven)$/.test(e?.message??'')?e.message:'unexpected_failure';
const valid=v=>typeof v==='string'&&v.length>20;
async function inventory(key){
 let offset=0,rows=[];
 for(let page=0;page<20;page++){
  const r=await fetch('https://api-sandbox.asaas.com/v3/accounts?limit=100&offset='+offset,{headers:{access_token:key,'User-Agent':'FraldaCycle-FC530/1.0'}});
  if(!r.ok)stop('inventory_unproven');
  const j=await r.json();
  if(!Array.isArray(j?.data)||typeof j.hasMore!=='boolean')stop('inventory_unproven');
  rows=rows.concat(j.data);
  if(!j.hasMore)return rows;
  offset+=100;
 }
 stop('inventory_unproven');
}
try{
 if(process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_ACTOR!=='bonecodesign'||process.env.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||process.env.FC530_INVENTORY_CONFIRMATION!=='VERIFICAR_INVENTARIO_FC530')stop('execution_rejected');
 if(!valid(process.env.ASAAS_SANDBOX_API_KEY))stop('parent_key_missing');
 const rows=await inventory(process.env.ASAAS_SANDBOX_API_KEY);
 console.log(rows.some(row=>row?.email===targetEmail)?'FC530_TARGET_PRESENT':'FC530_TARGET_ABSENT');
}catch(e){console.error('FC530_PROBE_STOP_'+safe(e));process.exitCode=1;}
