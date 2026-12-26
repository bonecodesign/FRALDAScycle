import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {bindPublicationPrice} from '../packages/contracts/publication-review.js';

function view(kind,value){
  const input={value,addEventListener(type,fn){this[type]=fn;}};
  const output={textContent:''};
  bindPublicationPrice(input,output,kind);
  return {input,output};
}

test('live sale preview uses the actual eight percent commission and never promises a final payout',()=>{
  const {input,output}=view('sale','100,00');
  assert.match(output.textContent,/8%.*8,00.*92,00/);
  assert.match(output.textContent,/antes da tarifa/i);
  input.value='37,90';input.input();
  assert.match(output.textContent,/3,03.*34,87/);
  input.value='0';input.input();
  assert.doesNotMatch(output.textContent,/34,87|R\$/);
  input.value='1.000,00';input.input();
  assert.match(output.textContent,/80,00.*920,00/);
});

test('a retained price cannot imply income on a donation or a product sale on an exchange',()=>{
  for (const kind of ['exchange','donation']){
    const {output}=view(kind,'100,00');
    assert.doesNotMatch(output.textContent,/R\$|92,00|8%/);
    assert.match(output.textContent,kind==='exchange'?/2,5%/:/sem comissão/i);
  }
});

test('app and site show the same accessible price preview',async()=>{
  for (const path of ['apps/app/publish.js','apps/site/publish.js']){
    const script=await readFile(new URL('../'+path,import.meta.url),'utf8');
    assert.match(script,/bindPublicationPrice\(/);
    const markup=path.includes('/app/')?await readFile(new URL('../apps/app/publish-5.html',import.meta.url),'utf8'):script;
    assert.match(markup,/id="publish-price-preview" role="status"/);
  }
});
