import {createHash} from 'node:crypto';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const eventTypes=new Set(['ORDER_STATUS_CHANGED','DRIVER_ASSIGNED','ORDER_AMOUNT_CHANGED','ORDER_REPLACED','ORDER_EDITED','POD_STATUS_CHANGED','POP_STATUS_CHANGED','DELIVERY_CODE_STATUS_CHANGED','ORDER_CREATED']);
const reviewTypes=new Set(['ORDER_AMOUNT_CHANGED','ORDER_REPLACED','ORDER_EDITED']);
const result=(decision,extra={})=>({decision,...extra,shipmentMutationAllowed:false,financialReleaseAllowed:false});

// Offline contract, not a webhook receiver. A separate, provider-verified
// authentication layer must supply authenticated=true. Never derive that flag
// from the incoming payload. Only authorized bound orders can request review.
export function classifyLalamoveEvent({authenticated=false,event,boundOrderId,priorDigest=null}={}){
 if(authenticated!==true)return result('authentication_required');
 if(!id(boundOrderId)||!id(event?.eventId)||typeof event?.eventVersion!=='string'||
    event.eventVersion.toLowerCase()!=='v3'||!eventTypes.has(event?.eventType)||
    event?.data?.order?.orderId!==boundOrderId)return result('unsupported_or_unbound');
 if(!Number.isSafeInteger(event.timestamp)||event.timestamp<=0)return result('invalid_timestamp');
 // Hash only bounded normalized event identity fields. It is not a signature,
 // nor a full payload-integrity hash. Use exact raw-body digest separately at ingestion.
 const digest=createHash('sha256').update(JSON.stringify([
   event.eventId,event.eventType,boundOrderId,event.timestamp
 ])).digest('hex');
 if(priorDigest!==null){
   if(typeof priorDigest!=='string'||!/^[a-f0-9]{64}$/.test(priorDigest))return result('invalid_prior_evidence');
   return result(priorDigest===digest?'duplicate_identity':'event_identity_conflict');
 }
 return result(reviewTypes.has(event.eventType)?'manual_review':'reconcile_bound_order',{digest});
}
