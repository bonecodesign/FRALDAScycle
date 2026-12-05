import { pathToFileURL } from 'node:url';
import { probe } from './lalamove-sandbox-probe.mjs';
import { createLalamoveClient } from '../apps/api/lalamove-client.js';
import { externalPartnerDeliveryCharge } from '../packages/contracts/commercial-rules.js';

const origin = 'https://rest.sandbox.lalamove.com';
const stops = [
  { address: 'Praça da Liberdade, Belo Horizonte, MG, Brasil', coordinates: { lat: -19.9319, lng: -43.9375 } },
  { address: 'Praça Sete de Setembro, Belo Horizonte, MG, Brasil', coordinates: { lat: -19.9191, lng: -43.9386 } },
];
function cents(value) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(value ?? ''))) return null;
  const [whole, fraction = ''] = String(value).split('.');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(n) && n > 0 && n <= 10000000 ? n : null;
}

export async function quoteProbe({ key, secret, fetchImpl = fetch, now = Date.now } = {}) {
  let calls = 0;
  const guardedFetch = async (url, options) => {
    if (++calls > 3 || !((url === origin + '/v3/cities' && options.method === 'GET') ||
      (url === origin + '/v3/quotations' && options.method === 'POST'))) throw Error('blocked_endpoint');
    return fetchImpl(url, { ...options, redirect: 'error' });
  };
  const catalog = await probe({ key, secret, fetchImpl: guardedFetch, now, includeServiceKeys: true });
  if (!catalog.ok || !catalog.beloHorizonteListed || !catalog.serviceKeys?.length) return { ok: false, reason: 'catalog_not_ready' };
  // Only use actual returned keys; exclude hourly, rental and special delivery variants.
  const candidates = catalog.serviceKeys.filter(k => !/HOUR|RENT|FOURH|SIXH|EIGHTH|ROUND|POOL|PRIORITY/.test(k));
  const moto = candidates.find(k => /MOTO|MOTORBIKE|LALAGO/.test(k));
  const car = candidates.find(k => /^(CAR|CARRO|LALAPRO|SEDAN|HATCHBACK)(_|$)/.test(k));
  const selected = [...new Set([moto, car].filter(Boolean))];
  if (!selected.length) return { ok: false, reason: 'service_selection_requires_review', serviceKeys: catalog.serviceKeys };
  const client = createLalamoveClient({ key: key.trim(), secret: secret.trim(), environment: 'sandbox', fetchImpl: guardedFetch, now });
  const quotes = [];
  for (const serviceType of selected) {
    try {
      const q = await client.quote({ stops, serviceType });
      const base = cents(q.priceBreakdown?.total);
      if (!base || q.priceBreakdown?.currency !== 'BRL' || q.serviceType !== serviceType ||
        Date.parse(q.expiresAt) <= now() || q.stops.some(s => !s.stopId)) {
        quotes.push({ serviceType, ok: false, reason: 'invalid_quote' });
        continue;
      }
      const charge = externalPartnerDeliveryCharge(base);
      quotes.push({ serviceType, ok: true, currency: 'BRL', baseFreightCents: base,
        platformFeeCents: charge.platformCents, customerTotalCents: charge.customerTotalCents,
        validForSeconds: Math.floor((Date.parse(q.expiresAt) - now()) / 1000) });
    } catch {
      quotes.push({ serviceType, ok: false, reason: 'quote_request_failed' });
    }
  }
  return { ok: quotes.length > 0 && quotes.every(q => q.ok), environment: 'sandbox', pricesAreMock: true,
    serviceKeys: catalog.serviceKeys, quotes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await quoteProbe({ key: process.env.LALAMOVE_SANDBOX_API_KEY, secret: process.env.LALAMOVE_SANDBOX_API_SECRET });
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
