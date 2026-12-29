import { deliverySplit } from "./commercial-rules.js";

// Projection only: actual provider fees and allocation require reconciliation.
export function projectFreightProcessingCost({ freightCents, simulatedProviderFeeCents = null }) {
  if (!Number.isSafeInteger(freightCents) || freightCents <= 0 || freightCents > 2147483647) {
    throw new RangeError("Invalid freight amount");
  }
  if (simulatedProviderFeeCents !== null &&
      (!Number.isSafeInteger(simulatedProviderFeeCents) || simulatedProviderFeeCents < 0 || simulatedProviderFeeCents > 2147483647)) {
    throw new RangeError("Invalid simulated freight processing fee");
  }
  const split = deliverySplit(freightCents);
  const total = simulatedProviderFeeCents === null ? null : split.customerTotalCents + simulatedProviderFeeCents;
  if (total !== null && (!Number.isSafeInteger(total) || total > 2147483647)) {
    throw new RangeError("Freight total exceeds supported amount");
  }
  return Object.freeze({
    freightCents,
    courierCents: split.courierCents,
    platformFeeCents: split.platformCents,
    processingFeePayer: "customer",
    providerProcessingFeeCents: simulatedProviderFeeCents,
    customerTotalCents: total,
    simulationOnly: true,
    feeHomologated: false,
    paymentAllowed: false,
    blockers: Object.freeze([
      simulatedProviderFeeCents === null ? "processor_fee_unknown" : "processor_fee_unhomologated",
      "processor_contract_not_homologated",
    ]),
  });
}

// Existing persisted quote/plan totals exclude the unhomologated processor fee.
// Keep the legacy total for compatibility, but expose its meaning explicitly.
export function pendingFreightProcessingFields(subtotalCents) {
  return Object.freeze({
    customerTotalBeforeProcessingCents: subtotalCents,
    processingFeePayer: "customer",
    providerProcessingFeeCents: null,
    customerTotalWithProcessingCents: null,
    processingFeeHomologated: false,
  });
}
