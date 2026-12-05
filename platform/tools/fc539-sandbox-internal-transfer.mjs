import { pathToFileURL } from 'node:url';

const origin = 'https://api-sandbox.asaas.com/v3';
const sellerEmail = 'fraldacycle.fc530.seller.r2@example.com';
const reference = 'fraldacycle-fc539-internal-transfer-v1';
const amount = 1;
const pendingStatuses = new Set(['PENDING', 'SCHEDULED', 'BANK_PROCESSING', 'BLOCKED']);
const terminalFailureStatuses = new Set(['FAILED', 'CANCELLED']);

const fail = code => { throw Error(code); };
const validKey = value => typeof value === 'string' && /^\$aact_hmlg_[A-Za-z0-9_=-]+$/.test(value);
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{3,128}$/.test(value);
const transferShape = transfer => ({
  hasExpectedReference: transfer?.externalReference === reference,
  hasExpectedValue: transfer?.value === amount,
  operationType: typeof transfer?.operationType === 'string' ? transfer.operationType : null,
  status: typeof transfer?.status === 'string' ? transfer.status : null,
});

export async function runInternalSandboxTransfer({ apiKey, fetchImpl = fetch, allowCreate = false, now = new Date() } = {}) {
  let stage = 'authentication';
  try {
    if (!validKey(apiKey)) fail('sandbox_key_required');
    const request = async (method, path, body) => {
      let response;
      try {
        response = await fetchImpl(origin + path, {
          method, redirect: 'error', signal: AbortSignal.timeout(method === 'POST' ? 30000 : 10000),
          headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'FraldaCycle-FC539/1.1', access_token: apiKey },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      } catch { fail('request_outcome_unknown'); }
      if (!response?.ok) fail('http_' + (Number.isInteger(response?.status) ? response.status : 0));
      try { return await response.json(); } catch { fail('invalid_response'); }
    };

    stage = 'balance';
    const balance = await request('GET', '/finance/balance');
    if (!Number.isFinite(balance?.balance) || balance.balance < amount) fail('insufficient_sandbox_balance');

    stage = 'destination';
    const accounts = await request('GET', '/accounts?limit=100&offset=0');
    if (!Array.isArray(accounts?.data) || accounts.hasMore !== false) fail('account_inventory_invalid');
    const matches = accounts.data.filter(account => account?.email === sellerEmail && validId(account?.walletId));
    if (matches.length !== 1) fail('destination_wallet_unavailable');
    const walletId = matches[0].walletId;

    const day = now.toISOString().slice(0, 10);
    stage = 'lookup';
    const list = await request('GET', '/transfers?dateCreated[ge]=' + day + '&dateCreated[le]=' + day + '&type=ASAAS_ACCOUNT&limit=100');
    if (!Array.isArray(list?.data) || list.hasMore !== false) fail('transfer_inventory_invalid');
    const prior = list.data.filter(transfer => transfer?.externalReference === reference);
    if (prior.length > 1) fail('ambiguous_reference');

    let transfer = prior[0];
    let created = false;
    if (!transfer) {
      if (!allowCreate) fail('transfer_not_found_readonly');
      stage = 'create';
      transfer = await request('POST', '/transfers/', { value: amount, walletId, externalReference: reference });
      created = true;
    }
    if (!validId(transfer?.id)) fail('transfer_response_invalid');

    stage = 'readback';
    transfer = await request('GET', '/transfers/' + encodeURIComponent(transfer.id));
    const observed = transferShape(transfer);
    if (!observed.hasExpectedReference || !observed.hasExpectedValue || observed.operationType !== 'INTERNAL') {
      return { ok: false, stage, code: 'transfer_mismatch', observed, financialTransitionAllowed: false };
    }
    if (terminalFailureStatuses.has(transfer.status)) fail('transfer_terminal_failure');
    if (transfer.status === 'DONE') {
      return { ok: true, code: 'sandbox_internal_transfer_reconciled', created, status: transfer.status, terminal: true, financialTransitionAllowed: false };
    }
    if (pendingStatuses.has(transfer.status)) {
      return { ok: true, code: 'sandbox_internal_transfer_pending', created, status: transfer.status, terminal: false, financialTransitionAllowed: false };
    }
    fail('transfer_status_unknown');
  } catch (error) {
    const allowed = /^(sandbox_key_required|request_outcome_unknown|invalid_response|http_\d+|insufficient_sandbox_balance|account_inventory_invalid|destination_wallet_unavailable|transfer_inventory_invalid|ambiguous_reference|transfer_not_found_readonly|transfer_response_invalid|transfer_mismatch|transfer_terminal_failure|transfer_status_unknown)$/;
    return { ok: false, stage, code: allowed.test(error?.message ?? '') ? error.message : 'unexpected_failure', financialTransitionAllowed: false };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const proof = await runInternalSandboxTransfer({ apiKey: process.env.ASAAS_SANDBOX_API_KEY, allowCreate: process.env.FC539_MODE === 'create' && process.env.GITHUB_RUN_ATTEMPT === '1' });
  console.log(JSON.stringify(proof));
  if (!proof.ok) process.exitCode = 1;
}
