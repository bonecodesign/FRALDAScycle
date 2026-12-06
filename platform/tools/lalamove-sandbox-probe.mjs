import { createHmac, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const URL = 'https://rest.sandbox.lalamove.com/v3/cities';
const PATH = '/v3/cities';
// The provider documents environment prefixes, not a restricted suffix alphabet.
function inspectCredential(value, prefix, isKey = false) {
  if (typeof value !== 'string' || !value.trim()) return { status: 'missing' };
  const normalized = value.trim();
  if (!normalized.startsWith(prefix) || normalized.length === prefix.length) return { status: 'not_sandbox_prefix' };
  if (!/^[\x21-\x7e]+$/.test(normalized) || (isKey && normalized.includes(':'))) return { status: 'invalid_format' };
  return { status: 'valid', normalized };
}

export async function probe({ key, secret, fetchImpl = fetch, now = Date.now, nonce = randomUUID, includeServiceKeys = false } = {}) {
  const keyCheck = inspectCredential(key, 'pk_test', true);
  const secretCheck = inspectCredential(secret, 'sk_test');
  if (keyCheck.status !== 'valid' || secretCheck.status !== 'valid') {
    return { ok: false, reason: 'missing_or_non_sandbox_credentials',
      apiKeyStatus: keyCheck.status, apiSecretStatus: secretCheck.status };
  }
  key = keyCheck.normalized;
  secret = secretCheck.normalized;
  const timestamp = String(now());
  const signature = createHmac('sha256', secret)
    .update([timestamp, 'GET', PATH, '', ''].join('\r\n')).digest('hex');
  try {
    const response = await fetchImpl(URL, {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { authorization: 'hmac ' + key + ':' + timestamp + ':' + signature,
        market: 'BR', 'request-id': nonce(), accept: 'application/json' },
    });
    if (response.status !== 200) return { ok: false, reason: 'unexpected_http_status', status: Number.isInteger(response.status) ? response.status : null };
    const payload = await response.json();
    if (!Array.isArray(payload?.data) || payload.data.length === 0) return { ok: false, reason: 'invalid_city_response' };
    const bh = payload.data.find(city => typeof city?.name === 'string' &&
      city.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'belo horizonte');
    const services = Array.isArray(bh?.services) ? bh.services : [];
    // Only report fixed booleans and counts; never print the upstream payload.
    return { ok: true, environment: 'sandbox', market: 'BR', authenticated: true,
      beloHorizonteListed: Boolean(bh), serviceCount: services.length,
      motorcycleListed: services.some(service => service?.key === 'MOTORCYCLE'),
      ...(includeServiceKeys ? { serviceKeys: [...new Set(services.map(service => service?.key)
        .filter(key => typeof key === 'string' && /^[A-Z0-9_]{1,64}$/.test(key)))].slice(0, 30) } : {}) };
  } catch {
    return { ok: false, reason: 'transport_or_parse_failure' };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await probe({ key: process.env.LALAMOVE_SANDBOX_API_KEY,
    secret: process.env.LALAMOVE_SANDBOX_API_SECRET });
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
