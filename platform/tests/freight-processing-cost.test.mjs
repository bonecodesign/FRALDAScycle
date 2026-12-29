import test from "node:test";
import assert from "node:assert/strict";
import { projectFreightProcessingCost } from "../packages/contracts/freight-processing-cost.js";

test("customer covers simulated processing cost without reducing courier or commission", () => {
  const x = projectFreightProcessingCost({freightCents: 2000, simulatedProviderFeeCents: 50});
  assert.equal(x.courierCents, 2000);
  assert.equal(x.platformFeeCents, 100);
  assert.equal(x.providerProcessingFeeCents, 50);
  assert.equal(x.customerTotalCents, 2150);
  assert.equal(x.processingFeePayer, "customer");
  assert.equal(x.paymentAllowed, false);
});
test("unknown cost does not masquerade as zero or allow a final total", () => {
  const x = projectFreightProcessingCost({freightCents: 2000});
  assert.equal(x.customerTotalCents, null);
  assert.equal(x.providerProcessingFeeCents, null);
  assert.ok(x.blockers.includes("processor_fee_unknown"));
  assert.equal(projectFreightProcessingCost({freightCents:2000,simulatedProviderFeeCents:0}).customerTotalCents,2100);
});
test("reject invalid values and totals exceeding database capacity", () => {
  for (const amount of [0,-1,1.5,NaN,2147483648]) assert.throws(()=>projectFreightProcessingCost({freightCents:amount}), RangeError);
  for (const fee of [-1,1.5,NaN,2147483648]) assert.throws(()=>projectFreightProcessingCost({freightCents:2000,simulatedProviderFeeCents:fee}), RangeError);
  assert.throws(()=>projectFreightProcessingCost({freightCents:2000,simulatedProviderFeeCents:2147483647}), RangeError);
});
