import test from 'node:test';
import assert from 'node:assert/strict';
import { quoteProbe } from '../tools/lalamove-sandbox-quotation.mjs';
const now = () => 1700000000000;
const config = { key: 'pk_test_fake', secret: 'sk_test_fake', now };
const cities = keys => ({ status: 200, ok: true, json: async () => ({ data: [{ name: 'Belo Horizonte', services: keys.map(key => ({ key })) }] }) });
const quotation = (serviceType, overrides = {}) => ({ status: 201, ok: true, json: async () => ({ data: { quotationId: 'private-test-id', serviceType,
  expiresAt: new Date(now()+300000).toISOString(), stops: [{ stopId: 'a' }, { stopId: 'b' }],
  priceBreakdown: { currency: 'BRL', total: '20.00' }, ...overrides } }) });
test('discovers service keys and quotes at most two, no order or contact data', async () => {
  const calls = [];
  const result = await quoteProbe({ ...config, fetchImpl: async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, 'error');
    if (options.method === 'GET') return cities(['LALAGO','CAR','LALAGOFOURH','TRUCK']);
    assert.equal(url, 'https://rest.sandbox.lalamove.com/v3/quotations');
    const {data} = JSON.parse(options.body);
    assert.equal(data.stops.length, 2);
    assert.equal(data.sender, undefined);
    assert.equal(data.recipients, undefined);
    return quotation(data.serviceType);
  } });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 3);
  assert.deepEqual(result.quotes.map(q => q.serviceType), ['LALAGO','CAR']);
  assert.equal(result.quotes[0].baseFreightCents, 2000);
  assert.equal(result.quotes[0].platformFeeCents, 100);
  assert.equal(result.quotes[0].customerTotalCents, 2100);
  assert.equal(result.pricesAreMock, true);
  assert.ok(!JSON.stringify(result).includes('private-test-id'));
});
test('production secrets rejected before network', async () => {
  let calls = 0;
  const result = await quoteProbe({ ...config, key:'pk_prod_fake', fetchImpl:async()=>{calls++;} });
  assert.equal(result.ok,false);
  assert.equal(calls,0);
});
test('unknown and hourly services do not trigger quotation', async () => {
  let calls=0;
  const result=await quoteProbe({...config,fetchImpl:async()=>{calls++;return cities(['TRUCK','LALAGOFOURH','INVALID KEY']);}});
  assert.equal(result.reason,'service_selection_requires_review');
  assert.deepEqual(result.serviceKeys,['TRUCK','LALAGOFOURH']);
  assert.equal(calls,1);
});
test('rejects wrong currency, expired quote and wrong service', async () => {
  for(const overrides of [{priceBreakdown:{currency:'USD',total:'20'}},{expiresAt:new Date(now()-1).toISOString()},{serviceType:'OTHER'}]){
    const result=await quoteProbe({...config,fetchImpl:async(url,options)=>options.method==='GET'?cities(['CAR']):quotation('CAR',overrides)});
    assert.equal(result.ok,false);
    assert.equal(result.quotes[0].reason,'invalid_quote');
  }
});

test('LalaPro is a motorcycle, never a substitute for a car quotation', async () => {
  for (const [keys, expected] of [
    [['LALAPRO', 'CAR'], ['LALAPRO', 'CAR']],
    [['LALAGO', 'LALAPRO', 'CAR'], ['LALAGO', 'CAR']],
    [['LALAGO', 'LALAPRO'], ['LALAGO']],
    [['LALAPRO'], ['LALAPRO']],
  ]) {
    const selected = [];
    const result = await quoteProbe({ ...config, fetchImpl: async (url, options) => {
      if (options.method === 'GET') return cities(keys);
      const { data } = JSON.parse(options.body);
      selected.push(data.serviceType);
      return quotation(data.serviceType);
    } });
    assert.equal(result.ok, true);
    assert.deepEqual(selected, expected);
    assert.deepEqual(result.quotes.map(q => q.serviceType), expected);
    assert.equal(result.pricesAreMock, true);
  }
});
