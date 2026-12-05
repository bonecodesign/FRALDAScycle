import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { probe } from '../tools/lalamove-sandbox-probe.mjs';

const credentials = { key: 'pk_test_fake', secret: 'sk_test_fake', now: () => 123456789, nonce: () => 'test-nonce' };
test('GET only, fixed sandbox host, market and signed empty body', async () => {
  const result = await probe({ ...credentials, fetchImpl: async (url, options) => {
    assert.equal(url, 'https://rest.sandbox.lalamove.com/v3/cities');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.body, undefined);
    assert.equal(options.headers.market, 'BR');
    assert.equal(options.headers['request-id'], 'test-nonce');
    const sig = createHmac('sha256', credentials.secret).update('123456789\r\nGET\r\n/v3/cities\r\n\r\n').digest('hex');
    assert.equal(options.headers.authorization, 'hmac pk_test_fake:123456789:' + sig);
    return { status: 200, json: async () => ({ data: [{ name: 'Belo Horizonte', services: [{ key: 'MOTORCYCLE' }] }] }) };
  } });
  assert.deepEqual(result, { ok: true, environment: 'sandbox', market: 'BR', authenticated: true, beloHorizonteListed: true, serviceCount: 1, motorcycleListed: true });
});
test('production or missing credentials never contact network', async () => {
  let calls = 0;
  for (const [key, secret] of [['pk_prod_fake','sk_test_fake'], ['pk_test_fake','sk_prod_fake'], ['', ''], ['pk_test_fake', undefined]]) {
    assert.equal((await probe({ key, secret, fetchImpl: async () => { calls++; } })).ok, false);
  }
  assert.equal(calls, 0);
});
test('HTTP error and transport failure never leak response or exception', async () => {
  assert.deepEqual(await probe({ ...credentials, fetchImpl: async () => ({ status: 401, json: async () => { throw Error('private'); } }) }), { ok: false, reason: 'unexpected_http_status', status: 401 });
  assert.deepEqual(await probe({ ...credentials, fetchImpl: async () => { throw Error('private'); } }), { ok: false, reason: 'transport_or_parse_failure' });
});
test('malformed response fails; missing BH is not coverage approval', async () => {
  assert.equal((await probe({ ...credentials, fetchImpl: async () => ({ status: 200, json: async () => ({ data: {} }) }) })).ok, false);
  const result = await probe({ ...credentials, fetchImpl: async () => ({ status: 200, json: async () => ({ data: [{ name: 'São Paulo', services: [] }] }) }) });
  assert.equal(result.authenticated, true);
  assert.equal(result.beloHorizonteListed, false);
});
