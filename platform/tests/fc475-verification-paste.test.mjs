import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/app/auth.js',import.meta.url),'utf8');
const start=source.indexOf('    digits.forEach((input, index) => {');
const end=source.indexOf('    verify.addEventListener("submit"',start);
assert.ok(start>=0&&end>start);
const snippet=source.slice(start,end);
function fixture(){
 let focused=-1;
 const fields=Array.from({length:6},(_,index)=>({value:'',handlers:{},focus(){focused=index;},addEventListener(name,fn){this.handlers[name]=fn;}}));
 new Function('digits',snippet)(fields);
 return {fields,focused:()=>focused,code:()=>fields.map(f=>f.value).join(''),paste(index,text){let prevented=false;fields[index].handlers.paste?.({clipboardData:{getData:()=>text},preventDefault(){prevented=true;}});return prevented;}};
}
test('full paste fills all six fields and focuses the last',()=>{const f=fixture();assert.equal(f.paste(0,'123456'),true);assert.equal(f.code(),'123456');assert.equal(f.focused(),5);});
test('full paste replaces prior digits even from another field',()=>{const f=fixture();f.fields[0].value='9';assert.equal(f.paste(3,' 654321 '),true);assert.equal(f.code(),'654321');});
test('invalid or partial paste is not intercepted by full-code handler',()=>{const f=fixture();f.fields[0].value='9';for(const value of ['1234567','12abc34','123'])assert.equal(f.paste(0,value),false);assert.equal(f.code(),'9');});
test('single digit entry and backspace behavior preserved',()=>{const f=fixture();f.fields[0].value='a2';f.fields[0].handlers.input();assert.equal(f.fields[0].value,'2');assert.equal(f.focused(),1);f.fields[1].handlers.keydown({key:'Backspace'});assert.equal(f.focused(),0);});
