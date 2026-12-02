import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../packages/contracts/marketplace-ui.js',import.meta.url),'utf8');
const start=source.indexOf('export async function renderSiteSearch()');
const end=source.indexOf('function currentCoordinates()',start);
const snippet=source.slice(start,end<0?undefined:end).replace('export async function','async function');
function fixture(){
 const calls=[],timers=new Map();let timerId=0;
 const element=(value='')=>({value,options:[],handlers:{},innerHTML:'',addEventListener(name,fn){this.handlers[name]=fn;}});
 const grid=element(),input=element('original'),kind=element(''),category=element(''),size=element('');
 const nodes={'.product-grid':grid,'#q':input,'#site-filter-kind':kind,'#site-filter-category':category,'#site-filter-size':size};
 const document={querySelector:key=>nodes[key],documentElement:{dataset:{}}};
 const search=filters=>new Promise((resolve,reject)=>calls.push({filters,resolve,reject}));
 const setup=new Function('document','window','loadLiveSearch','ApiError','setTimeout','clearTimeout',snippet+'\nreturn renderSiteSearch();');
 const initial=setup(document,{location:{href:'https://example.test/site/search'}},search,Error,fn=>{const id=++timerId;timers.set(id,fn);return id;},id=>timers.delete(id));
 const respond=(index,name)=>calls[index].resolve({items:[{}],markup:name});
 return {calls,grid,input,kind,document,timers,initial,respond,flush:async()=>{for(const [id,fn] of [...timers]){timers.delete(id);return fn();}}};
}
test('older response cannot overwrite a newer filter result',async()=>{const f=fixture();f.kind.value='donation';const next=f.kind.handlers.change();f.respond(1,'NEW');await next;f.respond(0,'OLD');await f.initial;assert.equal(f.grid.innerHTML,'NEW');});
test('older failure cannot replace a newer successful result',async()=>{const f=fixture();const next=f.kind.handlers.change();f.respond(1,'NEW');await next;f.calls[0].reject(Error('old'));await f.initial;assert.equal(f.grid.innerHTML,'NEW');assert.equal(f.document.documentElement.dataset.marketplaceState,'live');});
test('typing invalidates previous response before debounce fires',async()=>{const f=fixture();f.input.value='new';f.input.handlers.input();f.respond(0,'OLD');await f.initial;assert.notEqual(f.grid.innerHTML,'OLD');const next=f.flush();assert.equal(f.calls[1].filters.query,'new');f.respond(1,'NEW');await next;assert.equal(f.grid.innerHTML,'NEW');});
test('filter change cancels queued duplicate search',async()=>{const f=fixture();f.input.value='new';f.input.handlers.input();const next=f.kind.handlers.change();assert.equal(f.timers.size,0);f.respond(1,'NEW');await next;f.respond(0,'OLD');await f.initial;assert.equal(f.calls.length,2);});
test('latest error is rendered and current filters preserved',async()=>{const f=fixture();f.respond(0,'FIRST');await f.initial;f.kind.value='sale';const next=f.kind.handlers.change();f.calls[1].reject(Error('new'));await next;assert.match(f.grid.innerHTML,/Não foi possível/);assert.equal(f.calls[1].filters.kind,'sale');});
