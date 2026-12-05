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

test('diagnoses missing, swapped or malformed credentials without network or values', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; };
  const a = await probe({ key: '', secret: 'sk_test_fake', fetchImpl });
  assert.deepEqual(a, { ok: false, reason: 'missing_or_non_sandbox_credentials', apiKeyStatus: 'missing', apiSecretStatus: 'valid' });
  const b = await probe({ key: 'sk_test_fake', secret: 'pk_test_fake', fetchImpl });
  assert.equal(b.apiKeyStatus, 'not_sandbox_prefix');
  assert.equal(b.apiSecretStatus, 'not_sandbox_prefix');
  const c = await probe({ key: 'pk_test_bad:part', secret: 'sk_test_bad space', fetchImpl });
  assert.equal(c.apiKeyStatus, 'invalid_format');
  assert.equal(c.apiSecretStatus, 'invalid_format');
  assert.equal(calls, 0);
});
test('accepts sandbox prefixes with printable suffixes and trims outer whitespace', async () => {
  const result = await probe({ ...credentials, key: ' pk_test_fake.+= ', secret: ' sk_test_fake/+==\n', fetchImpl: async (url, options) => {
    const sig = createHmac('sha256', 'sk_test_fake/+==').update('123456789\r\nGET\r\n/v3/cities\r\n\r\n').digest('hex');
    assert.equal(options.headers.authorization, 'hmac pk_test_fake.+=:123456789:' + sig);
    return { status: 200, json: async () => ({ data: [{ name: 'Belo Horizonte', services: [] }] }) };
  } });
  assert.equal(result.ok, true);
});
