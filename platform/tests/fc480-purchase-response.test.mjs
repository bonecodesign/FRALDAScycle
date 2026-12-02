import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/app/listing.js',import.meta.url),'utf8');
const start=source.indexOf('async function beginPurchase('),end=source.indexOf('async function loadListing()',start);
assert.ok(start>=0);
const snippet=source.slice(start,end<0?undefined:end);
const listing={id:'synthetic-listing',status:'published',kind:'sale',available_units:3};
const transaction={id:'synthetic-order',status:'initiated',listing_id:listing.id,item_units:2};
function fixture(response){
 const calls=[],paths=[],storage=new Map([['fc.activeTransactionId','previous-order'],['fc.paymentIntentId','previous-payment']]);
 const apiRequest=async(path,options)=>{calls.push({path,options});return response;};
 const sessionStorage={setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
 const window={location:{assign:path=>paths.push(path)}};
 const begin=new Function('apiRequest','sessionStorage','window',snippet+'\nreturn beginPurchase;')(apiRequest,sessionStorage,window);
 const button={disabled:false,textContent:'Continuar para pagamento'},feedback={textContent:''};
 return {calls,paths,storage,button,feedback,run:(units=2)=>begin(listing,units,button,feedback)};
}
test('confirmed response for selected listing and units opens payment',async()=>{
 const f=fixture({transaction});await f.run();assert.deepEqual(f.paths,['/app/payment']);assert.equal(f.storage.get('fc.activeTransactionId'),transaction.id);assert.equal(f.storage.has('fc.paymentIntentId'),false);assert.deepEqual(f.calls[0].options.body,{itemUnits:2});
});
for(const [name,change] of [['wrong listing',{listing_id:'other-listing'}],['wrong quantity',{item_units:1}],['blank transaction identifier',{id:' '}],['non-string transaction identifier',{id:42}],['wrong status',{status:'paid'}]]){
 test(`reject ${name} without changing payment context`,async()=>{
  const f=fixture({transaction:{...transaction,...change}});await f.run();assert.deepEqual(f.paths,[]);assert.equal(f.storage.get('fc.activeTransactionId'),'previous-order');assert.equal(f.storage.get('fc.paymentIntentId'),'previous-payment');assert.equal(f.button.disabled,false);assert.match(f.feedback.textContent,/não foi confirmada/);
 });
}
test('unavailable quantity never calls the server',async()=>{const f=fixture({transaction});await f.run(4);assert.equal(f.calls.length,0);assert.equal(f.paths.length,0);assert.match(f.feedback.textContent,/Quantidade indisponível/);});
