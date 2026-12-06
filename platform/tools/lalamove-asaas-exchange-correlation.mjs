import {exchangeFreightLegReadiness} from '../packages/contracts/exchange-freight-readiness.js';
import {evaluateLalamoveSnapshot} from './lalamove-pod-reconciliation-offline.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const same=(...x)=>x.every(id)&&x.every(v=>v===x[0]);
// Synthetic exchange evidence only. No combined invoice or financial writes.
export function evaluateSyntheticExchangeCorrelation({transactionId,buyerId,sellerId,rows,evidence,now=Date.now()}={}){
 const blockers=[];
 let local;
 try{local=exchangeFreightLegReadiness({transactionId,buyerId,sellerId,rows,now});}catch{blockers.push('exchange_input_invalid');}
 if(!Number.isFinite(now)||!local?.localReady)blockers.push('exchange_local_not_ready');
 if(!Array.isArray(evidence)||evidence.length!==2)blockers.push('exchange_evidence_cardinality');
 const refs={orders:[],quotations:[],payments:[],stops:[],quotes:[],plans:[]};
 const legs=[];
 for(const n of [1,2]){
  const issues=[];
  const matches=Array.isArray(evidence)?evidence.filter(e=>e?.leg===n):[];
  const e=matches[0],row=Array.isArray(rows)?rows.find(r=>Number(r.exchange_leg)===n):null;
  const b=e?.binding,p=e?.payment,s=e?.settlement;
  if(matches.length!==1||!row||!b||!p||!s){legs.push({leg:n,matched:false,blockers:['leg_evidence_missing']});continue;}
  if(!same(b.transactionId,transactionId,p.transactionId,s.transactionId)||
     !same(b.shipmentId,row.shipment_id,p.shipmentId,s.shipmentId)||
     !same(b.localQuoteId,row.quote_id,p.quoteId)||
     !same(b.quotationId,row.provider_quote_id)||
     !same(b.orderId,s.orderId)||
     !same(b.paymentReference,p.reference)||
     !same(row.shipment_payer_id,p.payerId,s.recipientId))issues.push('leg_identity_mismatch');
  if(row.quote_status!=='locked')issues.push('leg_quote_not_locked');
  if(row.quote_provider!=='lalamove'||p.provider!=='asaas'||p.currency!=='BRL'||p.status!=='paid'||
    !Number.isSafeInteger(p.amountCents)||p.amountCents!==row.plan_total_cents||p.paidCount!==1)
    issues.push('leg_payment_mismatch');
  const checked=Date.parse(p.reconciledAt);
  if(!Number.isFinite(checked)||checked>now||now-checked>300000)issues.push('leg_payment_stale');
  if(p.refundPending!==false||p.disputePending!==false||p.chargebackPending!==false)issues.push('leg_financial_case');
  const d=evaluateLalamoveSnapshot({binding:b,snapshot:e.snapshot,previousStatus:e.previousStatus,now});
  if(d.decision!=='proof_metadata_observed'||!d.proofCandidate)issues.push('leg_delivery_pending');
  const approval=Date.parse(s.approvedAt),validation=Date.parse(s.validatedAt);
  if(!Number.isFinite(approval)||approval>now||!Number.isFinite(validation)||validation>now)issues.push('leg_confirmation_pending');
  for(const [k,v] of Object.entries({orders:b.orderId,quotations:b.quotationId,payments:b.paymentReference,stops:b.recipientStopId,quotes:row.quote_id,plans:row.plan_id}))refs[k].push(v);
  legs.push({leg:n,matched:issues.length===0,blockers:issues});
 }
 if(Object.values(refs).some(v=>v.length!==2||!v.every(id)||new Set(v).size!==2))blockers.push('exchange_evidence_not_independent');
 if(legs.some(l=>!l.matched))blockers.push('exchange_leg_not_matched');
 return {syntheticEvidenceMatched:blockers.length===0,legs,blockers:[...blockers,'exchange_leg_payment_not_configured','external_integration_not_homologated'],combinedInvoiceAllowed:false,externalChargeCreated:false,payoutAllowed:false,providerReconciled:false};
}
