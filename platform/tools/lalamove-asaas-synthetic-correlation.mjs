import {freightSettlementReconciliation} from '../packages/contracts/freight-settlement.js';
import {asaasEscrowReadiness} from '../packages/contracts/asaas-escrow-readiness.js';
import {evaluateLalamoveSnapshot} from './lalamove-pod-reconciliation-offline.mjs';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const matching=(...values)=>values.every(id)&&values.every(v=>v===values[0]);

// Dry-run evidence correlation only. All inputs are trusted local test fixtures,
// not incoming webhook payloads. No API, release, ledger writes or activation.
export function evaluateSyntheticSaleCorrelation(input={},now=Date.now()){
 const {binding,transaction,shipment,quote,plan,localPayment,providerPayment,escrow,settlement,snapshot,previousStatus}=input;
 const blockers=[];
 if(!Number.isFinite(now))blockers.push('invalid_clock');
 if(transaction?.kind!=='sale')blockers.push('sale_only');
 if(!matching(binding?.transactionId,transaction?.id,plan?.transaction_id,settlement?.transaction_id,localPayment?.transaction_id,quote?.transaction_id)||
    !matching(binding?.shipmentId,shipment?.id,settlement?.shipment_id)||
    !matching(binding?.transactionId,shipment?.transaction_id)||
    !matching(binding?.orderId,shipment?.provider_reference)||
    plan?.shipment_id!==null||quote?.shipment_id!==null||
    !matching(transaction?.buyer_id,shipment?.buyer_id,shipment?.logistics_payer_id)||
    !matching(binding?.localQuoteId,quote?.id,plan?.delivery_quote_id)||
    !matching(binding?.quotationId,quote?.provider_quote_id)||
    !matching(binding?.orderId,settlement?.provider_order_id)||
    !matching(binding?.paymentReference,localPayment?.provider_reference,providerPayment?.reference)||
    !matching(transaction?.buyer_id,plan?.payer_id,quote?.confirmed_by))blockers.push('cross_provider_identity_mismatch');
 if(quote?.status!=='locked')blockers.push('sale_quote_not_locked');
 if(providerPayment?.refundPending!==false||providerPayment?.disputePending!==false||providerPayment?.chargebackPending!==false)blockers.push('financial_case_pending');
 if(plan?.provider!=='lalamove'||quote?.provider!=='lalamove')blockers.push('logistics_provider_mismatch');
 if(!Number.isSafeInteger(localPayment?.amount_cents)||providerPayment?.amountCents!==localPayment.amount_cents)
   blockers.push('remote_amount_mismatch');
 const freight=freightSettlementReconciliation({plan,quote,transaction,payment:localPayment,paidCount:settlement?.paid_count,financialCasePending:settlement?.financial_case_pending});
 blockers.push(...freight.blockers.filter(b=>b!=='external_reconciliation_not_homologated'));
 const delivery=evaluateLalamoveSnapshot({binding,previousStatus,snapshot,now});
 if(delivery.decision!=='proof_metadata_observed'||!delivery.proofCandidate)blockers.push('provider_delivery_metadata_pending');
 // Never transform provider POD into local buyer approval or proof validation.
 const financial=asaasEscrowReadiness({settlement,payment:providerPayment,escrow},now);
 blockers.push(...financial.blockers);
 return Object.freeze({
  syntheticEvidenceMatched:blockers.length===0,
  blockers:Object.freeze([...new Set([...blockers,'external_integration_not_homologated'])]),
  providerReconciled:false,payoutAllowed:false,externalChargeCreated:false,shipmentMutationAllowed:false
 });
}
