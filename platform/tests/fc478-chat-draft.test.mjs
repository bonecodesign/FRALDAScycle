import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/app/negotiation.js',import.meta.url),'utf8');
const start=source.indexOf('  let retryKey=null, retryBody=null;');
const end=source.indexOf('  input.disabled=!chatAllowed;',start);
assert.ok(start>=0);
const snippet=source.slice(start,end<0?undefined:end);
function fixture(allowed=true){
 const calls=[];let handler,key=0;
 const input={value:'Primeira mensagem'},submit={disabled:!allowed},error={textContent:''};
 const apiRequest=(path,options)=>new Promise((resolve,reject)=>calls.push({path,options,resolve,reject}));
 const form={addEventListener(name,fn){if(name==='submit')handler=fn;}};
 const setup=new Function('form','chatAllowed','input','submit','error','crypto','blockedChatContent','apiRequest','transactionId','reloadMessages','notify',snippet);
 setup(form,allowed,input,submit,error,{randomUUID:()=>`synthetic-${++key}`},()=>'',apiRequest,'synthetic-operation',async()=>{},()=>{});
 return {input,submit,error,calls,send:()=>handler({preventDefault(){}})};
}
test('successful send preserves a different draft typed while waiting',async()=>{
 const f=fixture(),a=f.send();f.input.value='Próxima mensagem';f.calls[0].resolve({});await a;
 assert.equal(f.input.value,'Próxima mensagem');assert.equal(f.submit.disabled,false);
});
test('simultaneous submission is ignored while original message is pending',async()=>{
 const f=fixture(),a=f.send();f.input.value='Próxima mensagem';const b=f.send();const count=f.calls.length;
 for(const call of f.calls)call.resolve({});await Promise.all([a,b]);assert.equal(count,1);
});
test('unchanged submitted draft clears on success and next send uses new key',async()=>{
 const f=fixture(),a=f.send();f.calls[0].resolve({});await a;assert.equal(f.input.value,'');f.input.value='Outra mensagem';const b=f.send();f.calls[1].resolve({});await b;
 assert.notEqual(f.calls[0].options.body.idempotencyKey,f.calls[1].options.body.idempotencyKey);
});
test('failed request retains text and reuses key when retried unchanged',async()=>{
 const f=fixture(),a=f.send();f.calls[0].reject(Error('Falha sintética'));await a;assert.equal(f.input.value,'Primeira mensagem');assert.equal(f.submit.disabled,false);const b=f.send();f.calls[1].resolve({});await b;
 assert.equal(f.calls[0].options.body.idempotencyKey,f.calls[1].options.body.idempotencyKey);
});
test('unpaid or unauthorized chat never sends a message',async()=>{
 const f=fixture(false);await f.send();assert.equal(f.calls.length,0);assert.equal(f.submit.disabled,true);
});
