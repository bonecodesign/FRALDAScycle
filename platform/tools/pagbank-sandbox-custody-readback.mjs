import { pathToFileURL } from 'node:url';

const origin = 'https://sandbox.api.pagseguro.com';
const orderId = 'ORDE_29086B23-F805-4250-98DE-F7EC5BE2137A';
const chargeId = 'CHAR_9F83D914-0591-4F53-80E8-7F4473410D0C';
const reference = 'fc-pagbank-custody-release-49929039312';
const accountId = value => typeof value === 'string' && /^ACCO_[A-Z0-9-]{8,80}$/.test(value);
const cents = value => Number.isSafeInteger(value) && value >= 0 && value <= 1000 ? value : null;

export async function inspectExistingCustodyRefund({ token, primary, fetchImpl = fetch } = {}) {
  const proof = { ok: false, refundReconciled: false, querySucceeded: false,
    independentSettlementVerified: false, realMoneyMoved: false };
  let stage = 'configuration';
  try {
    if (typeof token !== 'string' || token.length < 16 || /\s/.test(token) || !accountId(primary))
      return { ...proof, stage, code: 'invalid_configuration' };
    async function get(path) {
      const result = await fetchImpl(origin + path, {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: 'Bearer ' + token, accept: 'application/json', 'x-api-version': '1.0' }
      });
      if (!result.ok) throw Error('http_error');
      return result.json();
    }
    stage = 'order';
    const order = await get('/orders/' + orderId);
    if (order?.id !== orderId || order.reference_id !== reference ||
        !Array.isArray(order.charges) || order.charges.length !== 1)
      return { ...proof, stage, code: 'order_mismatch' };
    const [charge] = order.charges;
    if (charge?.id !== chargeId || charge.amount?.currency !== 'BRL' || charge.amount.value !== 1000)
      return { ...proof, stage, code: 'charge_mismatch' };
    stage = 'split_link';
    const links = Array.isArray(charge.links) ? charge.links.filter(link => link?.rel === 'SPLIT') : [];
    if (links.length !== 1 || links[0].type !== 'GET' || typeof links[0].href !== 'string')
      return { ...proof, stage, code: 'split_link_mismatch' };
    const url = new URL(links[0].href);
    if (url.origin !== origin || url.username || url.password || url.search || url.hash ||
        !/^\/splits\/SPLI_[A-Z0-9-]{8,80}$/.test(url.pathname))
      return { ...proof, stage, code: 'split_link_mismatch' };
    stage = 'split';
    const split = await get(url.pathname);
    const list = split?.receivers;
    if (split?.id !== url.pathname.split('/').at(-1) || !Array.isArray(list) || list.length !== 2 ||
        !list.every(receiver => accountId(receiver?.account?.id)))
      return { ...proof, stage, code: 'split_mismatch' };
    const platform = list.find(receiver => receiver.account.id === primary);
    const secondary = list.find(receiver => receiver.account.id !== primary);
    if (platform?.amount?.value !== 100 || secondary?.amount?.value !== 900)
      return { ...proof, stage, code: 'receiver_mismatch' };
    const buyerRefundedCents = cents(charge.amount.summary?.refunded);
    const primaryRefundedCents = cents(platform.amount.refunded);
    const secondaryRefundedCents = cents(secondary.amount.refunded);
    const buyerRefundConfirmed = charge.status === 'CANCELED' && buyerRefundedCents === 1000;
    // The aggregate cannot establish that both receivers were individually reversed.
    const refundReconciled = buyerRefundConfirmed && primaryRefundedCents === 100 && secondaryRefundedCents === 900;
    return { ...proof, ok: refundReconciled, querySucceeded: true, refundReconciled,
      stage: 'receiver_reconciliation', code: refundReconciled ? 'individual_refund_matched' : 'individual_refund_unproven',
      buyerRefundConfirmed, buyerRefundedCents, primaryRefundedCents, secondaryRefundedCents };
  } catch {
    // Never emit response bodies, account IDs, headers, or credentials.
    return { ...proof, stage, code: 'read_failed' };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const proof = await inspectExistingCustodyRefund({
    token: process.env.TOKEN, primary: process.env.PRIMARY
  });
  console.log(JSON.stringify(proof));
  if (!proof.ok) process.exitCode = 1;
}
