import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=(await readFile(new URL('../apps/app/account-closure.js',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'');
async function fixture({failConfirm=false}={}){
 let focused=null,fail=failConfirm,current=null,sequence=0;
 const calls=[];
 const node=()=>({hidden:false,disabled:false,textContent:'',handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},focus(){focused=this;}});
 const field=()=>({...node(),value:''});
 const form=elements=>({...node(),elements,fieldset:{disabled:false},querySelector(){return this.fieldset;},reset(){for(const el of Object.values(elements))el.value='';}});
 const start=form({password:field()}),code=form({code:field()});code.hidden=true;
 const status=node(),summary=node(),cancel=node(),back=node(),feedback=node();status.hidden=true;
 const ids={'closure-start':start,'closure-code':code,'closure-status':status,'closure-summary':summary,'closure-cancel':cancel,'closure-feedback':feedback,'closure-code-cancel':back};
 async function apiRequest(path,options){calls.push({path,options});if(path.endsWith('/step-up/request'))return {challenge:'synthetic-challenge'};if(path.endsWith('/step-up/confirm')){if(fail){fail=false;throw Error('Código inválido');}return {grantId:'synthetic-grant'};}if(path.endsWith('/closure/request')){current={id:'synthetic-request',status:'cooling_off',version:1,cancelUntil:'2099-01-01T00:00:00Z'};return {};}if(path.endsWith('/cancel')){current=null;return {};}return {request:current};}
 await runInNewContext(source,{document:{getElementById:id=>ids[id]},apiRequest,crypto:{randomUUID:()=>`synthetic-key-${++sequence}`}});
 const submit=f=>f.handlers.submit({preventDefault(){}});
 async function begin(){start.elements.password.value='synthetic-password';await submit(start);}
 async function confirm(){code.elements.code.value='123456';await submit(code);}
 return {start,code,status,summary,feedback,calls,begin,confirm,back:()=>back.handlers.click(),cancel:()=>cancel.handlers.click(),focused:()=>focused};
}
test('challenge clears password field and focuses enabled code input',async()=>{
 const f=await fixture();await f.begin();assert.equal(f.start.elements.password.value,'');assert.equal(f.code.fieldset.disabled,false);assert.equal(f.focused(),f.code.elements.code);
});
test('back clears code and restores focus to password',async()=>{
 const f=await fixture();await f.begin();f.code.elements.code.value='123456';f.back();assert.equal(f.code.hidden,true);assert.equal(f.code.elements.code.value,'');assert.equal(f.start.hidden,false);assert.equal(f.start.elements.password.value,'');assert.equal(f.focused(),f.start.elements.password);
});
test('after confirmed closure and cancellation, a new request can enter its code',async()=>{
 const f=await fixture();await f.begin();await f.confirm();assert.equal(f.status.hidden,false);assert.equal(f.focused(),f.summary);await f.cancel();assert.equal(f.focused(),f.start.elements.password);await f.begin();assert.equal(f.code.hidden,false);assert.equal(f.code.fieldset.disabled,false);assert.equal(f.focused(),f.code.elements.code);await f.confirm();const requests=f.calls.filter(x=>x.path.endsWith('/closure/request'));assert.equal(requests.length,2);assert.notEqual(requests[0].options.body.idempotencyKey,requests[1].options.body.idempotencyKey);
});
test('wrong code allows retry without issuing another challenge',async()=>{
 const f=await fixture({failConfirm:true});await f.begin();await f.confirm();assert.equal(f.code.fieldset.disabled,false);assert.equal(f.feedback.textContent,'Código inválido');await f.confirm();assert.equal(f.calls.filter(x=>x.path.endsWith('/step-up/request')).length,1);assert.equal(f.calls.filter(x=>x.path.endsWith('/closure/request')).length,1);
});
