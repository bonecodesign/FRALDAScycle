import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const workflow=readFileSync(new URL('../../.github/workflows/lalamove-sandbox-fc586-diagnose.yml',import.meta.url),'utf8');
const lines=workflow.split('\n');
const start=lines.findIndex(line=>line.trim()==="node --input-type=module <<'NODE'");
const end=lines.findIndex((line,i)=>i>start&&line.trim()==='NODE');
assert.ok(start>=0&&end>start);
const script=lines.slice(start+1,end).map(line=>line.slice(10)).join('\n');
const token='synthetic-credential-not-real-123456';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
const functionURL='https://console.neon.tech/api/v2/projects/sparkling-recipe-71051335/branches/br-young-union-bejx6393/functions/lalamovewebhook';
const functionData={slug:'lalamovewebhook',invocation_url:origin+'/',active_deployment:{id:2,status:'completed'},current_deployment:{id:2}};
const response=(status,body)=>({status,json:async()=>body});

async function run(replies,credential=token){
 const reports=[],calls=[];
 const process={env:{FC585_NEON_LAB_API_KEY:credential},exitCode:0,exit(code){this.exitCode=code;throw Error('mock_exit');}};
 const fetch=async(url,opts)=>{
  calls.push({url,method:opts.method,redirect:opts.redirect,auth:opts.headers.authorization});
  const reply=replies.shift();
  assert.ok(reply,'unexpected request');
  if(reply instanceof Error)throw reply;
  return reply;
 };
 try{await runInNewContext('(async()=>{'+script+'})()',{process,fetch,AbortSignal,console:{log(value){reports.push(JSON.parse(value));}}});}
 catch(e){if(e.message!=='mock_exit')throw e;}
 assert.ok(calls.every(c=>c.method==='GET'&&c.redirect==='error'));
 assert.equal(JSON.stringify(reports).includes(token),false);
 return {reports,calls,exitCode:process.exitCode};
}
const has=(r,check,result)=>r.reports.some(x=>x.check===check&&x.result===result);

test('FC586 expected deployment and inactive health confirm preflight',async()=>{
 const r=await run([response(200,{data:functionData}),response(200,{reason:'inactive'})]);
 assert.equal(r.exitCode,0);
 assert.deepEqual(r.calls.map(c=>c.url),[functionURL,origin+'/health']);
 assert.equal(r.calls[0].auth,'Bearer '+token);
 assert.equal(r.calls[1].auth,undefined);
 assert.ok(has(r,'preflight','confirmed'));
});
test('FC586 denied authorization is categorized without body or credential',async()=>{
 const r=await run([response(403,{detail:token}),response(200,{reason:'inactive'})]);
 assert.equal(r.exitCode,1);
 assert.ok(has(r,'neon_http',403));
 assert.ok(has(r,'preflight','not_confirmed'));
});
test('FC586 mismatched function or unexpected deployment fail closed',async()=>{
 const r=await run([response(200,{data:{...functionData,slug:'different',current_deployment:{id:3}}}),response(200,{reason:'inactive'})]);
 assert.equal(r.exitCode,1);
 assert.ok(has(r,'function_contract','mismatch'));
 assert.ok(has(r,'deployment','unexpected'));
});
test('FC586 network and missing credential fail without leaking error or secret',async()=>{
 const r=await run([Error(token),response(503,{reason:token})]);
 assert.equal(r.exitCode,1);
 assert.ok(has(r,'transport','network_or_redirect'));
 assert.ok(has(r,'health','unexpected'));
 const missing=await run([],'');
 assert.equal(missing.exitCode,1);
 assert.equal(missing.calls.length,0);
 assert.ok(has(missing,'credential','missing_or_invalid_format'));
});
