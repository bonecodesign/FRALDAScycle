import assert from 'node:assert/strict';
import test from 'node:test';
import {probeAsaasSandbox} from '../tools/asaas-sandbox-probe.mjs';
const key='$aact_hmlg_SYNTHETIC_FIXTURE_NOT_A_REAL_KEY';
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
test('FC-487: missing, production and malformed keys never reach the network',async()=>{
  let calls=0;
  for(const apiKey of [undefined,'','$aact_prod_FAKE','abc',key+'\n']){
    assert.deepEqual(await probeAsaasSandbox({apiKey,fetchImpl:async()=>{calls++;}}),{ok:false,code:'sandbox_key_required'});
  }
  assert.equal(calls,0);
});
test('FC-487: successful probe is read-only, pinned to sandbox and redacts account fields',async()=>{
  const proof=await probeAsaasSandbox({apiKey:key,fetchImpl:async(url,options)=>{
    assert.equal(url,'https://api-sandbox.asaas.com/v3/myAccount/status/');assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.access_token,key);assert.equal(options.body,undefined);
    return reply({general:'APPROVED',privateField:'not-for-output'});
  }});
  assert.deepEqual(proof,{ok:true,code:'sandbox_authenticated'});
});
test('FC-487: authentication failures and other HTTP failures are sanitized',async()=>{
  for(const [status,code] of [[401,'authentication_rejected'],[403,'authentication_rejected'],[429,'sandbox_http_error'],[503,'sandbox_http_error']]){
    assert.deepEqual(await probeAsaasSandbox({apiKey:key,fetchImpl:async()=>reply({secret:key},status)}),{ok:false,code});
  }
});
test('FC-487: invalid success body does not prove authentication',async()=>{
  for(const body of [null,[],{}, {general:42}, {general:''}])assert.deepEqual(await probeAsaasSandbox({apiKey:key,fetchImpl:async()=>reply(body)}),{ok:false,code:'invalid_account_status'});
});
test('FC-487: errors and invalid JSON never disclose credentials or provider content',async()=>{
  for(const fetchImpl of [async()=>{throw Error(key);},async()=>new Response(key)])assert.deepEqual(await probeAsaasSandbox({apiKey:key,fetchImpl}),{ok:false,code:'sandbox_unavailable'});
});
