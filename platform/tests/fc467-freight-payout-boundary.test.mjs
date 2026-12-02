import assert from "node:assert/strict";
import test from "node:test";
import { prepareFreightLinkedPayout } from "../packages/contracts/freight-payout-link.js";
import { externalPartnerDeliveryCharge, saleSplit } from "../packages/contracts/commercial-rules.js";

function rowFor(base, fee, total) {
  const product = 10000;
  const split = saleSplit(product);
  return {
    active_quote_id: "synthetic-quote", active_quote_status: "locked", active_quote_confirmed_by: "synthetic-buyer",
    active_quote_provider: "fraldacycle_courier", active_quote_base_cents: base,
    active_quote_platform_fee_cents: fee, active_quote_total_cents: total,
    active_quote_shipment_id: null, freight_settlement_plan_id: "synthetic-plan",
    freight_plan_payer_id: "synthetic-buyer", freight_plan_provider: "fraldacycle_courier",
    freight_provider_amount_cents: base, freight_plan_platform_fee_cents: fee,
    freight_plan_total_cents: total, buyer_id: "synthetic-buyer", product_amount_cents: product,
    amount_cents: product + total, platform_fee_cents: split.platformCents + fee,
    delivery_fee_cents: base, seller_amount_cents: split.sellerCents,
  };
}

test("overflowing freight rejects both payout candidates without throwing", () => {
  const base = Number.MAX_SAFE_INTEGER;
  const fee = Number((BigInt(base) * 500n + 5000n) / 10000n);
  const row = rowFor(base, fee, base);
  for (const kind of ["seller", "courier"]) {
    const result = prepareFreightLinkedPayout(row, kind);
    assert.ok(result.blockers.includes("freight_plan_amount_invalid"));
    assert.ok(result.blockers.includes("payment_split_mismatch"));
  }
});

test("ordinary linked payouts retain the same split", () => {
  const quote = externalPartnerDeliveryCharge(2000);
  const row = rowFor(2000, quote.platformCents, quote.customerTotalCents);
  const seller = prepareFreightLinkedPayout(row, "seller");
  const courier = prepareFreightLinkedPayout(row, "courier");
  assert.deepEqual(seller.blockers, []);
  assert.deepEqual(courier.blockers, []);
  assert.equal(seller.sellerAmountCents + seller.productPlatformFeeCents + courier.courierAmountCents + courier.platformFeeCents, row.amount_cents);
});

test("mismatched but in-range fee still blocks both candidates", () => {
  const row = rowFor(2000, 101, 2101);
  for (const kind of ["seller", "courier"]) {
    assert.ok(prepareFreightLinkedPayout(row, kind).blockers.includes("freight_plan_amount_invalid"));
  }
});
