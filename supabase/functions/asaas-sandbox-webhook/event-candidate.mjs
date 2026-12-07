// Pure classification: no network, credentials, database or financial side effects.
const PAYMENT_CANDIDATES = Object.freeze({
  PAYMENT_REFUNDED: 'payment_refund_candidate',
  PAYMENT_CHARGEBACK_REQUESTED: 'payment_chargeback_candidate',
  PAYMENT_CHARGEBACK_DISPUTE: 'payment_chargeback_candidate',
  PAYMENT_AWAITING_CHARGEBACK_REVERSAL: 'payment_chargeback_reversal_pending_candidate',
  PAYMENT_CONFIRMED: 'payment_confirmation_candidate',
  PAYMENT_RECEIVED: 'payment_receipt_candidate',
});
const TRANSFER_EVENTS = new Set(['TRANSFER_PENDING','TRANSFER_DONE','TRANSFER_FAILED','TRANSFER_CANCELLED']);
const validId = v => typeof v === 'string' && v.trim().length > 0;
export function classifySandboxEvent(payload) {
  if (!validId(payload?.id) || typeof payload?.event !== 'string') return {kind:'invalid'};
  const base = {event_id:payload.id,event_type:payload.event};
  if (Object.hasOwn(PAYMENT_CANDIDATES,payload.event)) {
    if (!validId(payload.payment?.id) || payload.transfer?.id != null) return {kind:'invalid'};
    return {kind:'candidate',row:{...base,payment_id:payload.payment.id,candidate:PAYMENT_CANDIDATES[payload.event]}};
  }
  if (TRANSFER_EVENTS.has(payload.event)) {
    if (!validId(payload.transfer?.id) || payload.payment?.id != null) return {kind:'invalid'};
    return {kind:'candidate',row:{...base,transfer_id:payload.transfer.id,candidate:'transfer_lifecycle_candidate'}};
  }
  return {kind:'ignored'};
}
