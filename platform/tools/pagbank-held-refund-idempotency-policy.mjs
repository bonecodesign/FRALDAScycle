// FIN-04: offline policy only. No network, credentials or payment data.
import {createHash} from 'node:crypto';

const unresolvedReference = 'fc-pagbank-custody-refund-50690532396';
const candidateReference = 'fc-pagbank-held-refund-idem-v1';
const allowedSteps = new Set(['order-create', 'held-refund']);

export function planSandboxMutation({reference, step, environment} = {}) {
  if (environment !== 'sandbox') throw new Error('Sandbox only');
  if (reference === unresolvedReference) throw new Error('Prior ambiguous order cannot be retried');
  if (reference !== candidateReference) throw new Error('Unreviewed operation reference');
  if (!allowedSteps.has(step)) throw new Error('Unexpected step');
  const key = createHash('sha256').update(JSON.stringify(['fraldacycle','pagbank','sandbox',reference,step])).digest('hex');
  return Object.freeze({reference, step, idempotencyKey:key, dispatchAllowed:false});
}

export const heldRefundOfflineReference = candidateReference;
