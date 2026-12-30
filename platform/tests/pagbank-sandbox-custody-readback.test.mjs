import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectExistingCustodyRefund } from '../tools/pagbank-sandbox-custody-readback.mjs';

const primary = 'ACCO_PLATFORM-1234';
const secondary = 'ACCO_SELLER-123456';
const splitId = 'SPLI_FIXTURE-1234';
const origin = 'https://sandbox.api.pagseguro.com';
function fixture() {
  return {
    order: {
      id: 'ORDE_29086B23-F805-4250-98DE-F7EC5BE2137A',
      reference_id: 'fc-pagbank-custody-release-49929039312',
      charges: [{
        id: 'CHAR_9F83D914-0591-4F53-80E8-7F4473410D0C',
        status: 'CANCELED', amount: { currency: 'BRL', value: 1000, summary: { refunded: 1000 } },
        links: [{ rel: 'SPLIT', type: 'GET', href: origin + '/splits/' + splitId }]
      }]
    },
    split: { id: splitId, receivers: [
      { account: { id: primary }, amount: { value: 100, refunded: 100 } },
      { account: { id: secondary }, amount: { value: 900, refunded: 900 } }
    ] }
  };
}
async function inspect(data, override = {}) {
  const calls = [];
  const result = await inspectExistingCustodyRefund({
    token: 'fake-sandbox-token-123456', primary,
    fetchImpl: async (url, options) => {
      calls.push({ url, method: options.method, redirect: options.redirect });
      assert.equal(options.method, 'GET');
      assert.equal(options.redirect, 'error');
      assert.equal(new URL(url).origin, origin);
      const value = url.includes('/orders/') ? data.order : data.split;
      return { ok: true, json: async () => value };
    }, ...override
  });
  assert.ok(calls.length <= 2);
  return { result, calls };
}
test('individual values reconcile only without claiming independent settlement', async () => {
  const { result, calls } = await inspect(fixture());
  assert.equal(calls.length, 2);
  assert.equal(result.ok, true);
  assert.equal(result.refundReconciled, true);
  assert.equal(result.independentSettlementVerified, false);
  assert.equal(result.realMoneyMoved, false);
  assert.equal(JSON.stringify(result).includes(primary), false);
});
test('historical divergence: buyer 1000, receivers 0/0 is not a pass', async () => {
  const f = fixture(); f.split.receivers.forEach(r => r.amount.refunded = 0);
  const { result } = await inspect(f);
  assert.equal(result.querySucceeded, true);
  assert.equal(result.buyerRefundConfirmed, true);
  assert.equal(result.ok, false);
  assert.equal(result.refundReconciled, false);
  assert.equal(result.primaryRefundedCents, 0);
  assert.equal(result.secondaryRefundedCents, 0);
});
for (const [name, alter] of [
  ['aggregate 1000 with incorrect receiver allocations', f => { f.split.receivers[0].amount.refunded = 900; f.split.receivers[1].amount.refunded = 100; }],
  ['missing receiver amount', f => { delete f.split.receivers[1].amount.refunded; }],
  ['string refund amount', f => { f.split.receivers[1].amount.refunded = '900'; }],
  ['wrong secondary gross amount', f => { f.split.receivers[1].amount.value = 800; }],
  ['duplicate receiver identity', f => { f.split.receivers[1].account.id = primary; }],
  ['different split identity', f => { f.split.id = 'SPLI_DIFFERENT-1234'; }],
  ['paid charge despite refund amounts', f => { f.order.charges[0].status = 'PAID'; }],
  ['wrong currency', f => { f.order.charges[0].amount.currency = 'USD'; }],
  ['different historical order reference', f => { f.order.reference_id = 'different-order'; }],
  ['multiple split links', f => { f.order.charges[0].links.push(f.order.charges[0].links[0]); }]
]) {
  test(name, async () => {
    const f = fixture(); alter(f);
    const { result } = await inspect(f);
    assert.equal(result.ok, false);
    assert.equal(result.refundReconciled, false);
    assert.equal(result.independentSettlementVerified, false);
  });
}
test('production or redirected split links are never fetched', async () => {
  const f = fixture(); f.order.charges[0].links[0].href = 'https://api.pagseguro.com/splits/' + splitId;
  const { result, calls } = await inspect(f);
  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
});
test('invalid configuration never calls external API', async () => {
  const { result, calls } = await inspect(fixture(), { primary: undefined });
  assert.equal(result.ok, false);
  assert.equal(calls.length, 0);
});
test('network errors are sanitized', async () => {
  const { result } = await inspect(fixture(), { fetchImpl: async () => { throw Error('private response'); } });
  assert.equal(result.code, 'read_failed');
  assert.equal(JSON.stringify(result).includes('private response'), false);
});
