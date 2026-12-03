import assert from 'node:assert/strict';
import test from 'node:test';
import {inspectSellerEligibility} from '../tools/asaas-sandbox-seller-eligibility.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE';
const company={personType:'JURIDICA',cpfCnpj:'00000000000000',name:'private_name',email:'private_email'};
function fixture({commercial=company,status={general:'APPROVED'},accounts={data:[],hasMore:false},deny=false}={}){
 const calls=[];
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
 return {calls,fetchImpl:async(url,o)=>{
   assert.ok(url.startsWith('https://api-sandbox.asaas.com/v3/'));assert.equal(o.method,'GET');assert.equal(o.body,undefined);assert.equal(o.redirect,'error');assert.equal(o.headers.access_token,key);
   const p=new URL(url).pathname.replace('/v3','');calls.push(p);
   if(p==='/myAccount/status/')return reply(status);
   if(p==='/myAccount/commercialInfo/')return deny?reply({secret:key},403):reply(commercial);
   if(p==='/accounts')return reply(accounts);
   throw Error('unexpected');
 }};
}
const run=(m,k=key)=>inspectSellerEligibility({apiKey:k,fetchImpl:m.fetchImpl});
test('FC517 company and empty inventory prove preparation eligibility only',async()=>{
 const m=fixture(),r=await run(m);assert.equal(r.ok,true);assert.equal(r.parentKind,'company');assert.equal(r.parentApproved,true);assert.equal(r.eligibleForPreparation,true);assert.deepEqual(r.blockers,[]);assert.equal(r.splitEnabled,'not_verified');assert.equal(r.subaccountCreationAllowed,false);assert.equal(r.financialTransitionAllowed,false);assert.equal(m.calls.length,3);assert.doesNotMatch(JSON.stringify(r),/private_name|private_email|00000000000000|SYNTHETIC_FIXTURE/);
});
test('FC517 individual parent cannot create subaccount',async()=>{
 const r=await run(fixture({commercial:{personType:'FISICA',cpfCnpj:'00000000000'}}));assert.equal(r.parentKind,'individual');assert.equal(r.eligibleForPreparation,false);assert.ok(r.blockers.includes('parent_is_individual'));
});
test('FC517 unknown or contradictory metadata is not inferred as company',async()=>{
 for(const commercial of [null,{}, {personType:'JURIDICA'}, {personType:'JURIDICA',cpfCnpj:'00000000000'},{personType:'FISICA',cpfCnpj:'00000000000000'}]){
 const r=await run(fixture({commercial}));assert.equal(r.parentKind,'unknown');assert.equal(r.eligibleForPreparation,false);}
});
test('FC517 unapproved parent and existing accounts block preparation',async()=>{
 const r=await run(fixture({status:{general:'PENDING'},accounts:{data:[{walletId:'private_wallet',apiKey:'private_key'}],hasMore:false}}));assert.equal(r.parentApproved,false);assert.equal(r.subaccountInventory,'exists_unverified');assert.equal(r.eligibleForPreparation,false);assert.equal(r.blockers.length,2);assert.doesNotMatch(JSON.stringify(r),/private_wallet|private_key/);
});
test('FC517 malformed or truncated empty inventory is unknown',async()=>{
 for(const accounts of [null,{}, {data:[]},{data:[],hasMore:true}]){const r=await run(fixture({accounts}));assert.equal(r.subaccountInventory,'unknown');assert.equal(r.eligibleForPreparation,false);}
});
test('FC517 production key never reaches network and denied response is sanitized',async()=>{
 const m=fixture();assert.equal((await run(m,'$aact_prod_FAKE')).code,'sandbox_key_required');assert.deepEqual(m.calls,[]);
 const r=await run(fixture({deny:true}));assert.equal(r.ok,false);assert.equal(r.stage,'commercial_info');assert.equal(r.subaccountCreationAllowed,false);assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC_FIXTURE/);
});
