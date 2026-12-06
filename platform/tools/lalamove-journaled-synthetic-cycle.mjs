import { sandboxOrderLifecycle } from './lalamove-sandbox-order-lifecycle.mjs';

const ORDER_URL = 'https://rest.sandbox.lalamove.com/v3/orders';
const QUOTE_URL = 'https://rest.sandbox.lalamove.com/v3/quotations';
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

// Synthetic-only integration. No credentials accepted and no default transport.
// Journal methods must resolve only after durable commit, never inside a
// transaction enclosing a logistics call. The caller owns the private journal.
export async function runJournaledSyntheticCycle({journal,runId,transport,now=Date.now}={}) {
  if(!validId(runId) || typeof transport!=='function' ||
    !['inspect','reserve','bindOrder','recordTerminal'].every(name=>typeof journal?.[name]==='function'))
    return {ok:false,reason:'guard_rejected'};
  try {
    if((await journal.inspect()).state!=='empty')return {ok:false,reason:'slot_already_used'};
  } catch {return {ok:false,reason:'journal_unavailable'};}
  let orderAttempted=false;
  let boundOrderId;
  let reservationCommitted=false;
  const guardedTransport=async(url,options)=>{
    if(url===QUOTE_URL&&options.method==='POST'&&!orderAttempted)return transport(url,options);
    if(url===ORDER_URL&&options.method==='POST'&&!orderAttempted){
      orderAttempted=true;
      const quotationId=JSON.parse(options.body)?.data?.quotationId;
      const requestId=options.headers?.['request-id'];
      if(!validId(quotationId)||!validId(requestId))throw Error('invalid_intent');
      const reserved=await journal.reserve({runId,quotationId,requestId});
      if(reserved?.state!=='creation_uncertain')throw Error('reservation_not_confirmed');
      reservationCommitted=true;
      // Exactly one POST, using the same request-id that was committed.
      const response=await transport(url,options);
      if(!response.ok)return response;
      return {status:response.status,ok:response.ok,json:async()=>{
        const body=await response.json();
        const orderId=body?.data?.orderId;
        if(!validId(orderId))throw Error('invalid_order');
        const bound=await journal.bindOrder({requestId,orderId});
        if(bound?.state!=='order_bound')throw Error('binding_not_confirmed');
        boundOrderId=orderId;
        return body;
      }};
    }
    if(boundOrderId&&url===ORDER_URL+'/'+boundOrderId&&['GET','DELETE'].includes(options.method))
      return transport(url,options);
    throw Error('blocked_transport');
  };
  const result=await sandboxOrderLifecycle({
    key:'pk_test_fixture',secret:'sk_test_fixture',fetchImpl:guardedTransport,now,
    confirmation:'SYNTHETIC_ORDER_LIFECYCLE'
  });
  if(!result.ok)return {ok:false,reason:reservationCommitted?'reconciliation_required':
    orderAttempted?'reservation_unconfirmed_no_send':result.reason};
  if(!boundOrderId||result.final!=='CANCELED')return {ok:false,reason:'terminal_unconfirmed'};
  try {
    const terminal=await journal.recordTerminal({orderId:boundOrderId,status:'CANCELED'});
    if(terminal?.state!=='terminal')throw Error('terminal_not_committed');
  } catch {return {ok:false,reason:'terminal_journal_unconfirmed'};}
  return {...result,journalState:'terminal'};
}
