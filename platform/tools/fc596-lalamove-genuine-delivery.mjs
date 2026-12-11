import {createHmac,randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {createLalamoveClient} from '../apps/api/lalamove-client.js';
const origin='https://rest.sandbox.lalamove.com',orders=origin+'/v3/orders',quotes=origin+'/v3/quotations';
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const states=['ASSIGNING_DRIVER','ON_GOING','PICKED_UP','COMPLETED'];
const stops=[{address:'Praça da Liberdade, Belo Horizonte, MG, Brasil',coordinates:{lat:-19.9319,lng:-43.9375}},{address:'Praça Sete de Setembro, Belo Horizonte, MG, Brasil',coordinates:{lat:-19.9191,lng:-43.9386}}];
function coordinatesMatch(a,b){
 return ['lat','lng'].every(k=>a?.[k]!=null&&b?.[k]!=null&&String(a[k]).trim()!==''&&String(b[k]).trim()!==''&&Number.isFinite(Number(a[k]))&&Number.isFinite(Number(b[k]))&&Math.abs(Number(a[k])-Number(b[k]))<=0.0001);
}
function podMetadata(data,quotation){
 if(!Array.isArray(data.stops)||data.stops.length!==2)return false;
 // Order Details documents ordered stops with coordinates but may omit stopId.
 // Reject contradictory IDs; when omitted, independently check the coordinates.
 if(!data.stops.every((s,i)=>s&&
  (s.stopId==null?coordinatesMatch(s.coordinates,quotation.stops[i].coordinates??stops[i].coordinates):s.stopId===quotation.stops[i].stopId)))return false;
 const p=data.stops[1].POD;
 if(!['DELIVERED','SIGNED'].includes(p?.status)||typeof p.deliveredAt!=='string'||!Number.isFinite(Date.parse(p.deliveredAt)))return false;
 try{const u=new URL(p.image);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}
}
export async function runGenuineDeliveryPOD({approval,key,secret,phone,journal,fetchImpl=fetch,now=Date.now,pause=sleep,observe=()=>{},ready=()=>false}={}){
 const seen=new Set();let attempted=false,claimed=false,orderId,quotation;
 const result=(ok,reason,pod=false)=>({ok,reason,environment:'sandbox',observedStates:states.filter(s=>seen.has(s)),podMetadataVerified:pod,financialReleaseAllowed:false});
 if(approval!=='FC596_DELIVERY_POD_SANDBOX'||typeof key!=='string'||!/^pk_test[\x21-\x7e]+$/.test(key)||key.includes(':')||typeof secret!=='string'||!/^sk_test[\x21-\x7e]+$/.test(secret)||typeof phone!=='string'||!/^\+55[1-9]\d9\d{8}$/.test(phone)||!['inspect','reserve','bindOrder','recordTerminal'].every(k=>typeof journal?.[k]==='function'))return result(false,'guard_rejected');
 try{
  if((await journal.inspect()).state!=='empty')return result(false,'slot_already_used');
  if(await ready()!==true)return result(false,'receiver_not_ready');
  const transport=async(url,o)=>{
   if(url===quotes&&o.method==='POST'&&!quotation&&!attempted)return fetchImpl(url,{...o,redirect:'error'});
   if(url===orders&&o.method==='POST'&&!attempted){
    if(await ready()!==true)throw Error('receiver_not_ready');
    attempted=true;
    const data=JSON.parse(o.body)?.data;
    if(!quotation||data?.quotationId!==quotation.quotationId||data?.sender?.phone!==phone||data?.recipients?.length!==1||data.recipients[0]?.phone!==phone||data.isPODEnabled!==true)throw Error('intent_mismatch');
    if((await journal.reserve())?.state!=='creation_uncertain')throw Error('claim_unconfirmed');
    claimed=true;
    const r=await fetchImpl(url,{...o,redirect:'error'});
    if(!r.ok)return r;
    return {ok:r.ok,status:r.status,json:async()=>{
     const b=await r.json();if(!validId(b?.data?.orderId))throw Error('identity_invalid');
     if((await journal.bindOrder())?.state!=='order_bound')throw Error('binding_unconfirmed');
     orderId=b.data.orderId;
     return b;
    }};
   }
   if(orderId&&url===orders+'/'+orderId&&o.method==='GET')return fetchImpl(url,{...o,redirect:'error'});
   throw Error('blocked_endpoint');
  };
  const client=createLalamoveClient({key,secret,environment:'sandbox',fetchImpl:transport,now});
  quotation=await client.quote({stops,serviceType:'LALAGO'});
  const amount=String(quotation.priceBreakdown?.total??'');
  if(quotation.serviceType!=='LALAGO'||quotation.priceBreakdown?.currency!=='BRL'||!/^\d+(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0||Number(amount)>50||Date.parse(quotation.expiresAt)<=now())return result(false,'quote_rejected');
  const order=await client.placeOrder({quotation,sender:{name:'FC596 TEST SENDER',phone},recipient:{name:'FC596 TEST RECIPIENT',phone}});
  if(!orderId||order.orderId!==orderId)throw Error('identity_mismatch');
  observe(JSON.stringify({phase:'order_bound',orderDigest:createHmac('sha256',secret).update('fc583-order:'+orderId).digest('hex')}));
  observe('FC596_ORDER_CREATED_OPEN_SANDBOX_RECORDS');
  for(let n=0;n<40;n++){
   if(n)await pause(10000);
   const path='/v3/orders/'+orderId,t=String(now()),sig=createHmac('sha256',secret).update([t,'GET',path,'',''].join('\r\n')).digest('hex');
   const r=await transport(origin+path,{method:'GET',signal:AbortSignal.timeout(5000),headers:{authorization:'hmac '+key+':'+t+':'+sig,market:'BR','request-id':randomUUID(),accept:'application/json'}});
   if(r.status!==200)throw Error('detail_failed');
   const d=(await r.json())?.data;
   if(d?.orderId!==orderId||d.quotationId!==quotation.quotationId)throw Error('detail_mismatch');
   if(!states.includes(d.status))return result(false,'terminal_or_unknown_status_no_retry');
   if(!seen.has(d.status)){seen.add(d.status);observe('FC596_STATUS_'+d.status);}
   if(d.status==='COMPLETED'){
    const p=d.stops?.[1]?.POD;
    const status=['PENDING','DELIVERED','SIGNED','FAILED'].includes(p?.status)?p.status:'UNKNOWN';
    observe(JSON.stringify({phase:'pod_observation',status,deliveredAtValid:typeof p?.deliveredAt==='string'&&Number.isFinite(Date.parse(p.deliveredAt)),metadataVerified:podMetadata(d,quotation)}));
   }
   if(d.status==='COMPLETED'&&podMetadata(d,quotation)){
    if((await journal.recordTerminal())?.state!=='terminal')throw Error('terminal_unconfirmed');
    return result(true,'delivery_and_pod_metadata_confirmed',true);
   }
  }
  return result(false,'observation_window_ended_no_retry');
 }catch{return result(false,claimed?'reconciliation_required':attempted?'claim_unconfirmed_no_send':'preflight_failed');}
}
