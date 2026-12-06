import test from 'node:test';
import assert from 'node:assert/strict';
import {runSplitProof} from '../tools/fc544-asaas-sandbox-split-proof.mjs';
const ref='fraldacycle-fc544-synthetic-split-v1';
const customer={id:'cus_fixture',name:'FraldaCycle Cliente Teste',externalReference:'fraldacycle-fc492-synthetic-customer-v1',notificationDisabled:true};
const seller={email:'fraldacycle.fc530.seller.r2@example.com',walletId:'wallet_fixture'};
const payment={id:'pay_fixture',customer:customer.id,externalReference:ref,billingType:'PIX',value:100,netValue:99.01,status:'PENDING',split:[{id:'split_fixture',walletId:seller.walletId,fixedValue:91.01,status:'PENDING'}]};
const first={create:true,runNumber:'2',runAttempt:'1'};
function fixture({customers=[customer],accounts=[seller],prior=[payment],detail=payment,splits=payment.split.map(s=>({...s,payment:{id:payment.id,externalReference:ref}})),incomplete=false,splitIncomplete=false}={}){
 const calls=[];const response=v=>new Response(JSON.stringify(v));const inventory=data=>response({data,hasMore:incomplete});
 return {calls,fetchImpl:async(url,init)=>{
 const u=new URL(url);assert.equal(u.origin,'https://api-sandbox.asaas.com');const path=u.pathname.slice(3);calls.push({path,method:init.method,body:init.body&&JSON.parse(init.body)});
 if(path==='/customers')return inventory(customers);
 if(path==='/accounts')return inventory(accounts);
 if(path==='/payments'&&init.method==='GET')return inventory(prior);
 if(path==='/payments/pay_fixture')return response(detail);
 if(path==='/payments/splits/paid'){assert.equal(u.searchParams.get('paymentId'),payment.id);assert.equal(u.searchParams.get('limit'),'100');return response({data:splits,hasMore:splitIncomplete})}
 throw Error('unexpected');
 }};
}
const run=(m,opts={})=>runSplitProof({apiKey:'$aact_hmlg_fixture',fetchImpl:m.fetchImpl,now:new Date('2026-12-06T00:00:00Z'),...opts});
test('existing exact split is read-only and does not confirm',async()=>{const m=fixture();const p=await run(m);assert.equal(p.ok,true);assert.equal(p.created,false);assert.equal(p.platformResidualCents,800);assert.equal(p.paymentConfirmationAllowed,false);assert.ok(m.calls.every(x=>x.method==='GET'));});
test('all creation modes and non-sandbox key fail before network',async()=>{for(const opts of [first,{...first,runNumber:'3'},{...first,runAttempt:'2'},{apiKey:'production'}]){const m=fixture();assert.equal((await run(m,opts)).ok,false);assert.equal(m.calls.length,0)}});
test('missing or ambiguous reference fails without writing',async()=>{for(const prior of [[],[payment,payment],[{...payment,externalReference:'other'}]]){const m=fixture({prior});assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
test('identity and inventory checks preserved',async()=>{for(const opts of [{customers:[]},{accounts:[]},{accounts:[seller,seller]},{incomplete:true}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
test('dedicated inventory works even when full payment omits split',async()=>{const m=fixture({detail:{...payment,split:undefined}});assert.equal((await run(m)).ok,true);assert.ok(m.calls.every(x=>x.method==='GET'));});
test('split inventory must be complete and uniquely tied to payment',async()=>{const s={...payment.split[0],payment:{id:payment.id,externalReference:ref}};for(const opts of [{splits:[]},{splits:[s,s]},{splitIncomplete:true},{splits:[{...s,payment:{id:'pay_wrong'}}]},{splits:[{...s,payment:{id:payment.id,externalReference:'wrong'}}]}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});
test('full readback mismatch reports booleans without raw IDs',async()=>{const m=fixture({detail:{...payment,customer:'cus_wrong'}});const p=await run(m);assert.equal(p.code,'payment_mismatch');assert.equal(p.observed.customer,false);assert.equal(JSON.stringify(p).includes('cus_wrong'),false);});
test('split and fee mismatch fails closed',async()=>{for(const opts of [{detail:{...payment,netValue:98.99}},{splits:[]},{splits:[{...payment.split[0],walletId:'wrong',payment:{id:payment.id}}]}]){const m=fixture(opts);assert.equal((await run(m)).ok,false);assert.ok(m.calls.every(x=>x.method==='GET'))}});

import {createHash} from 'node:crypto';
import {confirmExistingSplit} from '../tools/fc544-asaas-sandbox-split-proof.mjs';
const hashId=v=>createHash('sha256').update(v).digest('hex');
const pending={...payment,description:'FraldaCycle FC544 split ficticio exclusivo Sandbox',dueDate:'2026-12-13'};
const confirmOpts={apiKey:'$aact_hmlg_fixture',confirmation:'CONFIRMAR_PAGAMENTO_FC544_SANDBOX',runNumber:'5',runAttempt:'1',expectedPaymentHash:hashId(payment.id),expectedSplitHash:hashId(payment.split[0].id)};
function settlementFixture({already=false,awaiting=false,timeout=false,wrongBinding=false,wrongWallet=false,net=99.01,duplicate=false,emptyList=false,directOverride={},directMissing=false}={}){
  let confirmed=already;const calls=[];
  const res=v=>new Response(JSON.stringify(v)),inv=data=>res({data,hasMore:false});
  const fetchImpl=async(url,init)=>{
    const u=new URL(url),path=u.pathname.slice(3);calls.push({path,method:init.method});
    assert.equal(u.origin,'https://api-sandbox.asaas.com');assert.equal(init.body,undefined);
    if(init.method==='POST'){assert.equal(path,'/sandbox/payment/pay_fixture/confirm');assert.equal(confirmed,false);confirmed=true;if(timeout)throw Error('timeout');return res({id:payment.id})}
    assert.equal(init.method,'GET');
    const split={...payment.split[0],walletId:wrongWallet?'wrong':seller.walletId,status:confirmed?(awaiting?'AWAITING_CREDIT':'DONE'):'PENDING'};
    if(path==='/customers')return inv([customer]);
    if(path==='/accounts')return inv([seller]);
    if(path==='/payments')return inv([wrongBinding?{...pending,id:'pay_wrong'}:pending]);
    if(path==='/payments/pay_fixture')return res({...pending,netValue:net,status:confirmed?(awaiting?'CONFIRMED':'RECEIVED'):'PENDING',split:[split]});
    if(path==='/lean/payments/pay_fixture')return res({id:payment.id,split:[split]});
    if(path==='/payments/splits/paid'){assert.equal(u.searchParams.get('paymentId'),payment.id);const row={...split,payment:{id:payment.id,externalReference:ref}};return inv(duplicate?[row,row]:confirmed&&!emptyList?[row]:[])}
    if(path==='/payments/splits/paid/split_fixture'){if(directMissing)return new Response('{}',{status:404});return res({...split,payment:{id:payment.id,externalReference:ref},...directOverride})}
    throw Error('unexpected');
  };return {fetchImpl,calls};
}
const settle=(m,opts={})=>confirmExistingSplit({...confirmOpts,fetchImpl:m.fetchImpl,...opts});
const posts=m=>m.calls.filter(c=>c.method==='POST');
test('FC544 confirms exact preverified Sandbox payment once and observes DONE',async()=>{const m=settlementFixture();const p=await settle(m);assert.equal(p.ok,true);assert.equal(p.settlementObserved,true);assert.equal(p.platformResidualCents,800);assert.equal(p.created,false);assert.equal(posts(m).length,1)});
test('FC544 already confirmed or read-only never writes',async()=>{for(const [opts,over] of [[{already:true},{}],[{}, {confirmation:'CONSULTAR_FC544_SANDBOX'}],[{already:true},{confirmation:'CONSULTAR_FC544_SANDBOX'}]]){const m=settlementFixture(opts);await settle(m,over);assert.equal(posts(m).length,0)}});
test('FC544 confirmation guard, binding, wallet, amount, duplicate block',async()=>{for(const opts of [{wrongBinding:true},{wrongWallet:true},{net:99},{duplicate:true}]){const m=settlementFixture(opts);assert.equal((await settle(m)).ok,false);assert.equal(posts(m).length,0)}for(const over of [{runNumber:'6'},{runAttempt:'2'},{apiKey:'production'},{confirmation:'other'}]){const m=settlementFixture();assert.equal((await settle(m,over)).ok,false);assert.equal(m.calls.length,0)}});
test('FC544 ambiguous confirmation never retries; awaiting credit is not settlement',async()=>{for(const opts of [{timeout:true},{awaiting:true}]){const m=settlementFixture(opts);const p=await settle(m);assert.equal(p.ok,false);assert.equal(p.confirmationAttempted,true);assert.equal(posts(m).length,1);assert.notEqual(p.settlementObserved,true)}});

test('FC544 empty inventory resolves only through exact individual paid split',async()=>{const m=settlementFixture({already:true,emptyList:true});const p=await settle(m,{confirmation:'CONSULTAR_FC544_SANDBOX'});assert.equal(p.ok,true);assert.equal(p.directVerified,true);assert.equal(p.listDivergence,true);assert.equal(p.paidCount,0);assert.equal(p.settlementObserved,true);assert.equal(m.calls.filter(c=>c.path==='/payments/splits/paid/split_fixture').length,1);assert.ok(m.calls.every(c=>c.method==='GET'))});
test('FC544 individual lookup fails closed on absent or inconsistent evidence',async()=>{for(const opts of [{directMissing:true},{directOverride:{id:'wrong'}},{directOverride:{walletId:'wrong'}},{directOverride:{fixedValue:90}},{directOverride:{totalValue:90}},{directOverride:{payment:{id:'pay_wrong'}}},{directOverride:{status:'PENDING'}}]){const m=settlementFixture({already:true,emptyList:true,...opts});const p=await settle(m,{confirmation:'CONSULTAR_FC544_SANDBOX'});assert.equal(p.ok,false);assert.notEqual(p.settlementObserved,true);assert.ok(m.calls.every(c=>c.method==='GET'))}});
test('FC544 live confirmation permanently retired before network',async()=>{const p=await confirmExistingSplit({apiKey:'$aact_hmlg_fixture',confirmation:'CONFIRMAR_PAGAMENTO_FC544_SANDBOX',runNumber:'5',runAttempt:'1'});assert.equal(p.code,'one_shot_guard');assert.equal(p.confirmationAttempted,false)});
