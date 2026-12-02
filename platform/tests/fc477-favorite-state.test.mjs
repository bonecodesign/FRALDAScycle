import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL( '../packages/contracts/marketplace-ui.js',import.meta.url),'utf8');
const start=source.indexOf('export function bindFavoriteButtons(');
const end=source.indexOf('\nexport async function renderFavorites(',start);
assert.ok(start>=0);
const snippet=source.slice(start,end<0?undefined:end).replace('export function','function');
function fixture(active=false){
 const calls=[],attrs={'aria-pressed':String(active)};let handler;
 const button={disabled:false,dataset:{liveFavorite:'synthetic-listing'},textContent:active?'♥':'♡',classList:{contains(){return active;},toggle(_,value){active=value;}},setAttribute(key,value){attrs[key]=value;},addEventListener(_,fn){handler=fn;}};
 const location={pathname:'/app/search'};
 const setFavorite=(id,saved)=>new Promise((resolve,reject)=>calls.push({id,saved,resolve,reject}));
 new Function('root','setFavorite','location',snippet+'\nbindFavoriteButtons(root);')({querySelectorAll:()=>[button]},setFavorite,location);
 return {button,calls,attrs,location,active:()=>active,click:()=>handler({preventDefault(){},stopPropagation(){}})};
}
test('rapid clicks send one request and expose busy state',async()=>{
 const f=fixture(),a=f.click(),b=f.click();const count=f.calls.length,busy=f.button.disabled;
 for(const call of f.calls)call.resolve();await Promise.all([a,b]);
 assert.equal(count,1);assert.equal(busy,true);assert.equal(f.button.disabled,false);
});
test('saving and removing update the accessible pressed state only after success',async()=>{
 const f=fixture();const a=f.click();assert.equal(f.attrs['aria-pressed'],'false');f.calls[0].resolve();await a;
 assert.equal(f.attrs['aria-pressed'],'true');assert.equal(f.active(),true);assert.equal(f.button.textContent,'♥');
 const b=f.click();assert.equal(f.calls[1].saved,false);f.calls[1].resolve();await b;assert.equal(f.attrs['aria-pressed'],'false');assert.equal(f.active(),false);
});
test('failed save preserves state and permits retry',async()=>{
 const f=fixture(),a=f.click();f.calls[0].reject(new Error('synthetic failure'));await a;
 assert.equal(f.attrs['aria-pressed'],'false');assert.equal(f.active(),false);assert.equal(f.button.disabled,false);
 const b=f.click();f.calls[1].resolve();await b;assert.equal(f.active(),true);
});
test('unauthenticated action redirects without changing state',async()=>{
 const f=fixture(true),a=f.click();f.calls[0].reject({status:401});await a;assert.equal(f.location.pathname,'/app/login');assert.equal(f.attrs['aria-pressed'],'true');assert.equal(f.active(),true);assert.equal(f.button.disabled,false);
});
