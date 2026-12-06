import test from 'node:test';
import assert from 'node:assert/strict';
import {repairExistingSplit} from '../tools/fc549-asaas-sandbox-split-repair.mjs';
const ref='fraldacycle-fc544-synthetic-split-v1';
const customer={id:'cus_fixture',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const seller={email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wallet_fixture'};
const payment={id:'pay_fixture',customer:customer.id,externalReference:ref,billingType:'PIX',value:100,netValue:99.01,status:'PENDING',description:'FraldaCycle FC544 split ficticio exclusivo Sandbox',dueDate:'2026-12-13',deleted:false,postalService:false};
const split={id:'split_fixture',walletId:seller.walletId,fixedValue:91.01,status:'PENDING'};
const approved={apiKey:'$aact_hmlg_fixture',confirmation:'CONFIRMAR_FC549_AJUSTE_SPLIT_SANDBOX',runNumber:'1',runAttempt:'1'};
function fixture({full=payment,lean={},paid=[],customers=[customer],accounts=[seller],prior=[payment],incomplete=false,timeout=false,postMissing=false,changedDue=false}={}){
 const calls=[];let updated=false;
 const response=v=>new Response(JSON.stringify(v));
 const inventory=data=>response({data,hasMore:incomplete});
 const fetchImpl=async(url,init)=>{
 const u=new URL(url), path=u.pathname.slice(3);assert.equal(u.origin,'https://api-sandbox.asaas.com');calls.push({path,method:init.method,body:init.body&&JSON.parse(init.body)});
 if(init.method==='PUT'){
 assert.equal(path,'/lean/payments/pay_fixture');assert.deepEqual(JSON.parse(init.body),{split:[{walletId:seller.walletId,fixedValue:91.01}]});assert.equal(updated,false);updated=true;if(timeout)throw Error('timeout');return response({id:payment.id});
 }
 assert.equal(init.method,'GET');assert.equal(init.body,undefined);
 if(path==='/customers')return inventory(customers);
 if(path==='/accounts')return inventory(accounts);
 if(path==='/payments')return inventory(prior);
 if(path==='/payments/pay_fixture')return response({...full,...(updated&&changedDue?{dueDate:'2026-12-14'}:{})});
 if(path==='/lean/payments/pay_fixture')return response({id:payment.id,...lean,...(updated&&!postMissing?{split:[split]}:{})});
 if(path==='/payments/splits/paid'){assert.equal(u.searchParams.get('paymentId'),payment.id);return inventory(paid)}
 throw Error('unexpected');
 };return {calls,fetchImpl};
}
const run=(m,opts={})=>repairExistingSplit({...approved,fetchImpl:m.fetchImpl,...opts});
const writes=m=>m.calls.filter(x=>x.method!=='GET');
test('one exact PUT only, verifies existing charge and residual, no confirmation',async()=>{const m=fixture();const p=await run(m);assert.equal(p.ok,true);assert.equal(p.updated,true);assert.equal(p.putAttempted,true);assert.equal(p.platformResidualCents,800);assert.equal(p.paymentConfirmationAllowed,false);assert.equal(p.created,false);assert.equal(writes(m).length,1)});
test('correct existing split is no-op',async()=>{const m=fixture({lean:{split:[split]}});const p=await run(m);assert.equal(p.code,'already_configured_no_write');assert.equal(writes(m).length,0)});
test('wrong split, malformed or conflicting split blocks',async()=>{for(const opts of [{lean:{split:[{...split,walletId:'wrong'}]}},{lean:{split:'bad'}},{full:{...payment,split:[split,split]}},{paid:[{...split,payment:{id:'pay_wrong'}}]},{full:{...payment,split:[split]},lean:{split:[{...split,id:'other'}]}}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.equal(writes(m).length,0)}});
test('identity, net, status, notification, inventory and key gates',async()=>{for(const opts of [{full:{...payment,status:'RECEIVED'}},{full:{...payment,netValue:98.99}},{full:{...payment,value:99}},{full:{...payment,description:'other'}},{full:{...payment,deleted:true}},{full:{...payment,customer:'cus_other'}},{customers:[{...customer,notificationDisabled:false}]},{accounts:[seller,seller]},{prior:[]},{prior:[payment,payment]},{incomplete:true}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.equal(writes(m).length,0)}});
test('all later runs, retries and unapproved mode block before network',async()=>{for(const opts of [{runNumber:'2'},{runAttempt:'2'},{confirmation:'read'},{apiKey:'production'}]){const m=fixture();assert.equal((await run(m,opts)).ok,false);assert.equal(m.calls.length,0)}});
test('ambiguous PUT, absent readback and changed due date stop without retry',async()=>{for(const opts of [{timeout:true},{postMissing:true},{changedDue:true}]){const m=fixture(opts);const p=await run(m);assert.equal(p.ok,false);assert.equal(p.putAttempted,true);assert.equal(writes(m).length,1);assert.equal(p.paymentConfirmationAllowed,false)}});
