import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {activateSandboxWebhook} from '../tools/fc585-neon-sandbox-activation.mjs';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech',path='/fc-lalamove-v3';
const neon='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const key='pk_test_fixture',secret='sk_test_fixture',neonToken='fixture_token_only_neon',now=()=>Date.parse('2030-01-01T00:00:00Z');
const base={approval:'FC588_ATIVAR_WEBHOOK_SANDBOX',key,secret,neonToken,now,pause:async()=>{}};
function fixture({wrongVersion=false,storeFails=false,registrationFails=false,badFunctionEnvelope=false,badDeploymentEnvelope=false,handshakeStatus=200}={}){
 let deployed=false;
 const calls=[],receipts=new Set();
 const fetchImpl=async(url,o)=>{
  calls.push([url,o.method]);
  assert.equal(o.redirect,'error');
  if(url===neon){
   assert.equal(o.headers.authorization,'Bearer '+neonToken);
   const id=wrongVersion?9:deployed?5:4;
   const active_deployment={id,status:'completed'};
   const fn={slug:'lalamovewebhook',invocation_url:origin+'/',active_deployment,current_deployment:active_deployment};
   return Response.json(badFunctionEnvelope?{data:fn}:{function:fn});
  }
  if(url===neon+'/deployments'){
   assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'Bearer '+neonToken);
   assert.deepEqual(JSON.parse(o.body.get('environment')),{FC_WEBHOOK_MODE:'active',LALAMOVE_SANDBOX_API_KEY:key,LALAMOVE_SANDBOX_API_SECRET:secret});
   assert.equal(o.body.has('zip'),false);
   deployed=true;return Response.json(badDeploymentEnvelope?{id:5,status:'completed'}:{deployment:{id:5,status:'completed'}},{status:201});
  }
  if(url===origin+'/health')return Response.json({reason:deployed?'configured_not_external_proof':'inactive'});
  if(url===origin+path){
   assert.equal(o.method,'POST');assert.equal(o.headers?.authorization,undefined);
   if(!o.body){assert.equal(Object.hasOwn(o,'body'),false);assert.equal(o.headers,undefined);return Response.json({reason:handshakeStatus===200?'connection_check':'invalid_body'},{status:handshakeStatus});}
   const b=JSON.parse(o.body),sig=createHmac('sha256',secret).update([String(b.timestamp),'POST',path,'',JSON.stringify(b.data)].join('\r\n')).digest('hex');
   if(b.signature!==sig)return Response.json({reason:'authentication_rejected'},{status:401});
   assert.equal(b.apiKey,key);assert.equal(b.data.order.orderId,'FC585_SYNTHETIC_RECEIPT');
   if(storeFails)return Response.json({reason:'retry_required'},{status:503});
   receipts.add(b.signature);return Response.json({reason:'received_for_reconciliation'});
  }
  assert.equal(url,'https://rest.sandbox.lalamove.com/v3/webhook');assert.equal(o.method,'PATCH');
  assert.equal(o.headers.market,'BR');
  const hmac=createHmac('sha256',secret).update([String(now()),'PATCH','/v3/webhook','',o.body].join('\r\n')).digest('hex');
  assert.equal(o.headers.authorization,'hmac '+key+':'+now()+':'+hmac);
  assert.equal(receipts.size,1);
  assert.deepEqual(JSON.parse(o.body),{data:{url:origin+path}});
  return registrationFails?Response.json({errors:[]},{status:422}):Response.json({data:{url:origin+path}});
 };
 return {fetchImpl,calls,receipts};
}
test('FC585 scoped deploy, authenticated synthetic persistence and one sandbox webhook registration',async()=>{
 const f=fixture(),r=await activateSandboxWebhook({...base,...f});
 assert.equal(r.ok,true);assert.equal(r.syntheticOnly,true);assert.equal(r.financialReleaseAllowed,false);assert.equal(f.receipts.size,1);
 assert.equal(f.calls.filter(x=>x[1]==='PATCH').length,1);
 assert.doesNotMatch(JSON.stringify(r),/fixture_token|sk_test|pk_test/);
});
test('FC585 rejects non-sandbox credentials or missing authorization before network',async()=>{
 for(const patch of [{key:'pk_prod_fixture'},{secret:'sk_prod_fixture'},{approval:''},{neonToken:''}]){
  const f=fixture();assert.equal((await activateSandboxWebhook({...base,...f,...patch})).reason,'guard_rejected');assert.equal(f.calls.length,0);
 }
});
test('FC585 unexpected deployment and failed receipt never register webhook',async()=>{
 const a=fixture({wrongVersion:true});assert.equal((await activateSandboxWebhook({...base,...a})).reason,'unexpected_initial_deployment');assert.equal(a.calls.length,1);
 const b=fixture({storeFails:true});assert.equal((await activateSandboxWebhook({...base,...b})).reason,'synthetic_persistence_failed');assert.equal(b.calls.filter(x=>x[1]==='PATCH').length,0);
});
test('FC585 uncertain registration is reported without automatic retry',async()=>{
 const f=fixture({registrationFails:true});const r=await activateSandboxWebhook({...base,...f});
 assert.equal(r.reason,'registration_unconfirmed_no_retry');assert.equal(r.registrationAttempted,true);assert.equal(f.calls.filter(x=>x[1]==='PATCH').length,1);
});

test('FC587 rejects undocumented envelopes before subsequent mutations',async()=>{
 const a=fixture({badFunctionEnvelope:true});const x=await activateSandboxWebhook({...base,...a});assert.equal(x.ok,false);assert.equal(x.phase,'preflight');assert.equal(a.calls.length,1);
 const b=fixture({badDeploymentEnvelope:true});const y=await activateSandboxWebhook({...base,...b});assert.equal(y.reason,'deployment_identity_uncertain');assert.equal(b.calls.filter(c=>c[1]==='POST').length,1);assert.equal(b.calls.filter(c=>c[1]==='PATCH').length,0);
});

test('FC588 handshake uses a truly absent body, categorizes HTTP errors, and blocks registration',async()=>{
 const f=fixture({handshakeStatus:400}),logs=[];
 const r=await activateSandboxWebhook({...base,...f,observe:s=>logs.push(s)});
 assert.equal(r.reason,'handshake_failed');assert.equal(r.registrationAttempted,false);
 assert.equal(f.calls.filter(x=>x[1]==='PATCH').length,0);
 assert.deepEqual(logs.map(x=>JSON.parse(x)),[{check:'handshake',http:400,reason:'invalid_body'}]);
});
