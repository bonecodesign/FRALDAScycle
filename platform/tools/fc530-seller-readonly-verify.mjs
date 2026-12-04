const validKey=value=>typeof value==='string'&&value.length>20;
const stop=code=>{throw Error(code);};
export const isSafeAccount=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length>0;
async function verify(key){
  if(!validKey(key))stop('seller_key_missing');
  const response=await fetch('https://api-sandbox.asaas.com/v3/myAccount',{headers:{access_token:key,'User-Agent':'FraldaCycle-FC530/1.0'}});
  if(!response.ok)stop('seller_auth_rejected');
  const account=await response.json();
  if(!isSafeAccount(account))stop('seller_response_invalid');
  return true;
}
if(process.argv[1]?.endsWith('fc530-seller-readonly-verify.mjs')){
  try{
    if(process.env.GITHUB_REPOSITORY!=='bonecodesign/FRALDAScycle'||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_ACTOR!=='bonecodesign'||process.env.GITHUB_TRIGGERING_ACTOR!=='bonecodesign'||process.env.FC530_CONFIRMATION!=='VALIDAR_CUSTODIA_SELLER_FC530')stop('execution_rejected');
    await verify(process.env.ASAAS_SANDBOX_SELLER_API_KEY);
    console.log('FC530_SELLER_READONLY_OK');
  }catch(error){
    const known=/^(seller_key_missing|seller_auth_rejected|seller_response_invalid|execution_rejected)$/.test(error?.message??'')?error.message:'unexpected_failure';
    console.error('FC530_STOP_'+known); process.exitCode=1;
  }
}
