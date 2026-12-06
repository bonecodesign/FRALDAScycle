import test from 'node:test';
import assert from 'node:assert/strict';
import {saleSplit} from '../packages/contracts/commercial-rules.js';
import {evaluateSyntheticSaleCorrelation} from '../tools/lalamove-asaas-synthetic-correlation.mjs';
const now=Date.parse('2030-01-10T12:00:00Z');
function fixture(){
 const split=saleSplit(10000);
 return {
  binding:{transactionId:'t1',shipmentId:'s1',localQuoteId:'q1',quotationId:'pq1',orderId:'o1',recipientStopId:'stop2',paymentReference:'pay1'},
  transaction:{id:'t1',kind:'sale',amount_cents:10000,buyer_id:'buyer1'},
  shipment:{id:'s1',transaction_id:'t1',provider_reference:'o1',buyer_id:'buyer1',logistics_payer_id:'buyer1'},
  quote:{id:'q1',transaction_id:'t1',shipment_id:null,provider_quote_id:'pq1',status:'locked',confirmed_by:'buyer1',provider:'lalamove',base_freight_cents:512,platform_fee_cents:26,customer_total_cents:538},
  plan:{delivery_quote_id:'q1',transaction_id:'t1',shipment_id:null,payer_id:'buyer1',provider:'lalamove',provider_amount_cents:512,platform_fee_cents:26,customer_total_cents:538},
  localPayment:{transaction_id:'t1',provider_reference:'pay1',status:'paid',amount_cents:10538,platform_fee_cents:split.platformCents+26,delivery_fee_cents:512,seller_amount_cents:split.sellerCents},
  providerPayment:{provider:'asaas',status:'paid',reference:'pay1',amountCents:10538,refundPending:false,disputePending:false,chargebackPending:false,reconciledAt:'2030-01-10T11:59:00Z'},
  escrow:{status:'active',guaranteeId:'g1',paymentReference:'pay1',expiresAt:'2030-01-12T00:00:00Z',reconciledAt:'2030-01-10T11:59:00Z'},
  settlement:{id:'proof1',transaction_id:'t1',shipment_id:'s1',provider_order_id:'o1',kind:'sale',shipment_status:'delivered',transaction_status:'in_delivery',paid_count:1,payment_blocked:false,financial_case_pending:false,approved_at:'2030-01-10T11:00:00Z',validated_at:'2030-01-10T11:30:00Z'},
  previousStatus:'PICKED_UP',
  snapshot:{orderId:'o1',quotationId:'pq1',status:'COMPLETED',stops:[{stopId:'stop1'},{stopId:'stop2',POD:{status:'DELIVERED',image:'https://example.test/synthetic-proof',deliveredAt:'2030-01-10T10:00:00Z'}}]}
 };
}
const evaluate=x=>evaluateSyntheticSaleCorrelation(x,now);
function blocked(x,reason){
 const result=evaluate(x);
 assert.equal(result.syntheticEvidenceMatched,false);
 assert.ok(result.blockers.includes(reason),JSON.stringify(result));
 assert.equal(result.payoutAllowed,false);
 assert.equal(result.shipmentMutationAllowed,false);
}
test('correlated synthetic sale conserves cents and never authorizes payout',()=>{
 const x=fixture(),r=evaluate(x);
 assert.equal(x.localPayment.amount_cents,x.localPayment.platform_fee_cents+x.localPayment.delivery_fee_cents+x.localPayment.seller_amount_cents);
 assert.deepEqual(r,{syntheticEvidenceMatched:true,blockers:['external_integration_not_homologated'],providerReconciled:false,payoutAllowed:false,externalChargeCreated:false,shipmentMutationAllowed:false});
});
test('cross-order, transaction, quote, shipment, payer and payment substitution fail closed',()=>{
 for(const mutate of [
  x=>x.settlement.provider_order_id='other',
  x=>x.localPayment.transaction_id='other',
  x=>x.plan.shipment_id='other',
  x=>x.quote.shipment_id='s1',
  x=>x.shipment.transaction_id='other',
  x=>x.shipment.provider_reference='other',
  x=>x.shipment.logistics_payer_id='other',
  x=>x.quote.provider_quote_id='other',
  x=>x.plan.payer_id='other',
  x=>x.providerPayment.reference='other',
 ]){const x=fixture();mutate(x);blocked(x,'cross_provider_identity_mismatch');}
});
test('amount drift, duplicate payment, changed quote and dispute cannot pass correlation',()=>{
 for(const [mutate,reason] of [
  [x=>x.providerPayment.amountCents++,'remote_amount_mismatch'],
  [x=>x.localPayment.platform_fee_cents++,'payment_split_mismatch'],
  [x=>x.settlement.paid_count=2,'payment_cardinality_invalid'],
  [x=>x.quote.status='superseded','quote_changed_or_unconfirmed'],
  [x=>x.quote.status='confirmed','sale_quote_not_locked'],
  [x=>delete x.providerPayment.refundPending,'financial_case_pending'],
  [x=>x.providerPayment.disputePending=true,'financial_case_pending'],
 ]){const x=fixture();mutate(x);blocked(x,reason);}
});
test('provider proof is not recipient approval; cancelled and invalid POD stay blocked',()=>{
 for(const [mutate,reason] of [
  [x=>x.settlement.approved_at=null,'receiver_approval_pending'],
  [x=>x.settlement.validated_at=null,'proof_validation_pending'],
  [x=>x.snapshot.status='CANCELED','provider_delivery_metadata_pending'],
  [x=>x.snapshot.stops[1].POD.status='FAILED','provider_delivery_metadata_pending'],
 ]){const x=fixture();mutate(x);blocked(x,reason);}
});
test('unreconciled guarantee, stale payment and non-sale remain blocked',()=>{
 for(const [mutate,reason] of [
  [x=>x.escrow.paymentReference='other','asaas_guarantee_unreconciled'],
  [x=>x.providerPayment.reconciledAt='2030-01-10T11:54:00Z','provider_reconciliation_stale'],
  [x=>x.transaction.kind='exchange','sale_only'],
  [x=>x.transaction.kind='donation','sale_only'],
 ]){const x=fixture();mutate(x);blocked(x,reason);}
});
