import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateSyntheticExchangeCorrelation} from '../tools/lalamove-asaas-exchange-correlation.mjs';
const now=Date.parse('2030-01-10T12:00:00Z');
function fixture(){
 const x={transactionId:'t1',buyerId:'buyer',sellerId:'seller',rows:[],evidence:[],now};
 for(const n of [1,2]){
  const recipient=n===1?'seller':'buyer',sender=n===1?'buyer':'seller',base=n===1?512:880,fee=n===1?26:44,total=base+fee;
  const shipmentId='s'+n,localQuoteId='q'+n,quotationId='pq'+n,orderId='o'+n,paymentReference='p'+n,recipientStopId='stop'+n;
  x.rows.push({exchange_leg:n,shipment_id:shipmentId,shipment_transaction_id:'t1',shipment_recipient_id:recipient,shipment_sender_id:sender,shipment_payer_id:recipient,
   quote_id:localQuoteId,quote_shipment_id:shipmentId,quote_transaction_id:'t1',quote_status:'locked',quote_confirmed_by:recipient,quote_provider:'lalamove',quote_currency:'BRL',quote_base_cents:base,quote_platform_fee_cents:fee,quote_total_cents:total,provider_quote_id:quotationId,
   plan_id:'plan'+n,plan_quote_id:localQuoteId,plan_transaction_id:'t1',plan_shipment_id:shipmentId,plan_payer_id:recipient,plan_provider:'lalamove',plan_provider_amount_cents:base,plan_platform_fee_cents:fee,plan_total_cents:total});
  x.evidence.push({leg:n,binding:{transactionId:'t1',shipmentId,localQuoteId,quotationId,orderId,paymentReference,recipientStopId},
   payment:{transactionId:'t1',shipmentId,quoteId:localQuoteId,reference:paymentReference,payerId:recipient,provider:'asaas',currency:'BRL',status:'paid',amountCents:total,paidCount:1,reconciledAt:'2030-01-10T11:59:00Z',refundPending:false,disputePending:false,chargebackPending:false},
   settlement:{transactionId:'t1',shipmentId,orderId,recipientId:recipient,approvedAt:'2030-01-10T11:00:00Z',validatedAt:'2030-01-10T11:30:00Z'},
   previousStatus:'PICKED_UP',snapshot:{orderId,quotationId,status:'COMPLETED',stops:[{stopId:'sender'+n},{stopId:recipientStopId,POD:{status:'DELIVERED',image:'https://example.test/proof',deliveredAt:'2030-01-10T10:00:00Z'}}]}});
 }
 return x;
}
test('two independent synthetic legs correlate without invoice or payout',()=>{
 const r=evaluateSyntheticExchangeCorrelation(fixture());assert.equal(r.syntheticEvidenceMatched,true);assert.deepEqual(r.legs.map(l=>l.matched),[true,true]);assert.equal(r.combinedInvoiceAllowed,false);assert.equal(r.payoutAllowed,false);assert.equal(r.externalChargeCreated,false);
});
test('cross-leg reference reuse and payment substitution blocked',()=>{
 const x=fixture();x.evidence[1].binding.paymentReference=x.evidence[0].binding.paymentReference;x.evidence[1].payment.reference=x.evidence[0].payment.reference;
 assert.ok(evaluateSyntheticExchangeCorrelation(x).blockers.includes('exchange_evidence_not_independent'));
 const y=fixture();y.evidence[1].payment.payerId='seller';assert.ok(evaluateSyntheticExchangeCorrelation(y).legs[1].blockers.includes('leg_identity_mismatch'));
});
test('amount mismatch, stale payment, disputes and partial delivery block only matched evidence',()=>{
 for(const [change,reason] of [[e=>e.payment.amountCents++,'leg_payment_mismatch'],[e=>e.payment.reconciledAt='2030-01-10T11:50:00Z','leg_payment_stale'],[e=>e.payment.refundPending=true,'leg_financial_case'],[e=>e.snapshot.status='CANCELED','leg_delivery_pending'],[e=>e.settlement.approvedAt=null,'leg_confirmation_pending']]){
 const x=fixture();change(x.evidence[1]);const r=evaluateSyntheticExchangeCorrelation(x);assert.equal(r.syntheticEvidenceMatched,false);assert.equal(r.legs[0].matched,true);assert.ok(r.legs[1].blockers.includes(reason));assert.equal(r.payoutAllowed,false);
 }
});
test('missing or duplicate legs and shared plan fail closed',()=>{
 for(const change of [x=>x.evidence.pop(),x=>x.evidence.push(x.evidence[0]),x=>x.rows[1].plan_id=x.rows[0].plan_id]){
 const x=fixture();change(x);assert.equal(evaluateSyntheticExchangeCorrelation(x).syntheticEvidenceMatched,false);
 }
});

test('paid leg requires locked quote and independent recipient confirmation',()=>{
 const x=fixture();x.rows[1].quote_status='confirmed';x.rows[1].quote_expires_at='2030-01-11T00:00:00Z';
 assert.ok(evaluateSyntheticExchangeCorrelation(x).legs[1].blockers.includes('leg_quote_not_locked'));
 const y=fixture();delete y.evidence[1].payment.chargebackPending;
 assert.ok(evaluateSyntheticExchangeCorrelation(y).legs[1].blockers.includes('leg_financial_case'));
});
