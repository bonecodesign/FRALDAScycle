import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=(await readFile(new URL('../apps/app/data-export.js',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'');
function fixture({failConfirm=false}={}){
 let focused=null,fail=failConfirm;
 const calls=[];
 const field=value=>({value,focus(){focused=this;}});
 const node=()=>({hidden:false,disabled:false,textContent:'',handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},replaceChildren(){}});
 const form=elements=>{const f={...node(),elements,fieldset:{disabled:false},querySelector(){return this.fieldset;},reset(){for(const [key,el] of Object.entries(elements))el.value=key==='format'?'json':'';}};return f;};
 const start=form({password:field(''),format:field('json')}),code=form({code:field('')});code.hidden=true;
 const feedback=node(),list=node(),refresh=node(),cancel=node();
 const ids={'export-start':start,'export-code':code,'export-feedback':feedback,'export-list':list,'export-refresh':refresh,'export-cancel':cancel};
 async function apiRequest(path,options){calls.push({path,options});if(path.endsWith('/step-up/request'))return {challenge:'synthetic-challenge'};if(path.endsWith('/step-up/confirm')){if(fail){fail=false;throw Error('Código inválido');}return {grantId:'synthetic-grant'};}if(path.endsWith('/prepare'))return {};if(options?.method==='POST')return {request:{id:'synthetic-export',status:'pending_storage',version:1}};return {items:[]};}
 runInNewContext(source,{document:{getElementById:id=>ids[id]},apiRequest});
 const submit=f=>f.handlers.submit({preventDefault(){}});
 async function begin(){start.elements.password.value='synthetic-password';start.elements.format.value='csv';await submit(start);}
 async function confirm(){code.elements.code.value='123456';await submit(code);}
 return {start,code,feedback,calls,begin,confirm,cancel:()=>cancel.handlers.click(),focused:()=>focused};
}
test('a second export reopens an enabled code form after completion',async()=>{
 const f=fixture();await f.begin();await f.confirm();await f.begin();assert.equal(f.code.hidden,false);assert.equal(f.code.fieldset.disabled,false);assert.equal(f.focused(),f.code.elements.code);
});
test('cancel clears credentials and returns focus to password input',async()=>{
 const f=fixture();await f.begin();f.code.elements.code.value='123456';f.cancel();assert.equal(f.start.hidden,false);assert.equal(f.start.fieldset.disabled,false);assert.equal(f.start.elements.password.value,'');assert.equal(f.code.elements.code.value,'');assert.equal(f.focused(),f.start.elements.password);await f.begin();assert.equal(f.code.fieldset.disabled,false);
});
test('after challenge, the password is no longer in the form but remains available for authorized preparation',async()=>{
 const f=fixture();await f.begin();assert.equal(f.start.elements.password.value,'');await f.confirm();const prepared=f.calls.find(x=>x.path.endsWith('/prepare'));assert.equal(prepared.options.body.password,'synthetic-password');assert.equal(f.focused(),f.start.elements.password);
});
test('failed code confirmation unlocks retry without starting another request',async()=>{
 const f=fixture({failConfirm:true});await f.begin();await f.confirm();assert.equal(f.code.fieldset.disabled,false);assert.equal(f.code.hidden,false);assert.equal(f.feedback.textContent,'Código inválido');await f.confirm();assert.equal(f.calls.filter(x=>x.path.endsWith('/step-up/request')).length,1);assert.equal(f.calls.filter(x=>x.path.endsWith('/prepare')).length,1);
});
