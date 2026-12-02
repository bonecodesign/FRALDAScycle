import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/app/donations.js',import.meta.url),'utf8');
const start=source.indexOf("document.getElementById('donation-read-address').addEventListener");
const end=source.indexOf("forms.receipt.addEventListener",start);
assert.ok(start>=0&&end>start);
const snippet=source.slice(start,end);
function fixture(){
 let handler;
 const calls=[],button={disabled:false,addEventListener(_,fn){handler=fn;}},output={rows:[],replaceChildren(){this.rows=[];},append(p){this.rows.push(p.textContent);}},feedback={textContent:''};
 const document={getElementById:id=>id==='donation-address'?output:button,createElement:()=>({textContent:''})};
 const apiRequest=path=>new Promise((resolve,reject)=>calls.push({path,resolve,reject}));
 const setup=new Function('document','apiRequest','feedback','button','output',"let selected={shipment_id:'synthetic-a'},selectionEpoch=0;\n"+snippet+"\nreturn {select(shipment){selectionEpoch++;selected=shipment?{shipment_id:shipment}:null;button.disabled=!shipment;output.replaceChildren();feedback.textContent='';}};");
 const view=setup(document,apiRequest,feedback,button,output);
 return {button,output,feedback,calls,select:view.select,read:()=>handler({currentTarget:button})};
}
const result=name=>({items:[{address_snapshot:{street:name}}]});
test('FC-482: selecting the same donation again invalidates a previous address read',async()=>{
 const f=fixture(),a=f.read();f.select('synthetic-a');const b=f.read();
 f.calls[0].resolve(result('old'));await a;assert.deepEqual(f.output.rows,[]);assert.equal(f.button.disabled,true);
 f.calls[1].resolve(result('new'));await b;assert.deepEqual(f.output.rows,['new']);assert.equal(f.button.disabled,false);
});
test('FC-482: a late failure cannot overwrite another selection or unlock its pending read',async()=>{
 const f=fixture(),a=f.read();f.select('synthetic-b');const b=f.read();
 f.calls[0].reject(Error('old error'));await a;assert.equal(f.feedback.textContent,'');assert.equal(f.button.disabled,true);
 f.calls[1].resolve(result('new'));await b;assert.deepEqual(f.output.rows,['new']);
});
test('FC-482: deselection hides any later response and leaves read disabled',async()=>{
 const f=fixture(),a=f.read();f.select(null);f.calls[0].resolve(result('old'));await a;assert.deepEqual(f.output.rows,[]);assert.equal(f.button.disabled,true);
});
test('FC-482: current read failure is shown and permits retry',async()=>{
 const f=fixture(),a=f.read();f.calls[0].reject(Error('current error'));await a;assert.equal(f.feedback.textContent,'current error');assert.equal(f.button.disabled,false);
});
