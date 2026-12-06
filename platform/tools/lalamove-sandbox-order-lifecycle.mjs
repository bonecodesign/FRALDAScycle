import { createHmac, randomUUID } from 'node:crypto';
import { createLalamoveClient } from '../apps/api/lalamove-client.js';

const origin = 'https://rest.sandbox.lalamove.com';
const statuses = new Set(['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED','CANCELED','REJECTED','EXPIRED']);
const safeId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
const stops = [
  { address: 'Praça da Liberdade, Belo Horizonte, MG, Brasil', coordinates: { lat: -19.9319, lng: -43.9375 } },
  { address: 'Praça Sete de Setembro, Belo Horizonte, MG, Brasil', coordinates: { lat: -19.9191, lng: -43.9386 } },
];

// Preparation only: no CLI or workflow, no real contacts, no production host.
// Caller must supply an explicit transport; the current tests use a mock.
export async function sandboxOrderLifecycle({ key, secret, fetchImpl, now = Date.now, confirmation } = {}) {
  if (confirmation !== 'SYNTHETIC_ORDER_LIFECYCLE' || typeof fetchImpl !== 'function' ||
    !/^pk_test[\x21-\x7e]+$/.test(key ?? '') || key.includes(':') ||
    !/^sk_test[\x21-\x7e]+$/.test(secret ?? '')) return { ok: false, reason: 'guard_rejected' };
  let orderId;
  let createAttempted = false;
  let calls = 0;
  const guardedFetch = async (url, options) => {
    const allowed = (options.method === 'POST' && [origin+'/v3/quotations',origin+'/v3/orders'].includes(url)) ||
      (safeId(orderId) && url === origin+'/v3/orders/'+orderId && ['GET','DELETE'].includes(options.method));
    if (!allowed || ++calls > 5) throw Error('blocked_transport');
    return fetchImpl(url, {...options, redirect:'error'});
  };
  async function orderRequest(method) {
    const path = '/v3/orders/'+orderId;
    const timestamp = String(now());
    const signature = createHmac('sha256',secret).update([timestamp,method,path,'',''].join('\r\n')).digest('hex');
    return guardedFetch(origin+path,{method,signal:AbortSignal.timeout(10000),headers:{
      authorization:'hmac '+key+':'+timestamp+':'+signature,market:'BR','request-id':randomUUID(),accept:'application/json'
    }});
  }
  async function detail() {
    const response = await orderRequest('GET');
    if (response.status !== 200) throw Error('detail_failed');
    const data = (await response.json())?.data;
    if (data?.orderId !== orderId || !statuses.has(data.status)) throw Error('detail_mismatch');
    return data.status;
  }
  try {
    const client = createLalamoveClient({key,secret,environment:'sandbox',fetchImpl:guardedFetch,now});
    const quotation = await client.quote({stops,serviceType:'LALAGO'});
    if (quotation.serviceType !== 'LALAGO' || quotation.priceBreakdown?.currency !== 'BRL' ||
      !/^\d+(?:\.\d{1,2})?$/.test(String(quotation.priceBreakdown?.total ?? '')) ||
      Number(quotation.priceBreakdown.total) <= 0 || Date.parse(quotation.expiresAt) <= now()) return {ok:false,reason:'quote_rejected'};
    // Deliberately invalid dialable numbers: synthetic mock tests only.
    createAttempted = true;
    const order = await client.placeOrder({quotation,sender:{name:'FC TEST SENDER',phone:'00000000000'},recipient:{name:'FC TEST RECIPIENT',phone:'00000000000'}});
    if (!safeId(order.orderId)) return {ok:false,reason:'creation_uncertain_no_retry'};
    orderId = order.orderId;
    const initial = await detail();
    if (initial !== 'ASSIGNING_DRIVER') return {ok:false,reason:'manual_review_no_retry',initial};
    const canceled = await orderRequest('DELETE');
    if (canceled.status !== 204) return {ok:false,reason:'cancellation_unconfirmed_no_retry',initial};
    const final = await detail();
    return {ok:final==='CANCELED',initial,final,podRequested:true,calls};
  } catch {
    return {ok:false,reason:createAttempted?'order_state_uncertain_no_retry':'quotation_failed'};
  }
}
