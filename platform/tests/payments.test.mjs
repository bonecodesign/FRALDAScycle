import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createPaymentService } from "../apps/api/payment-service.js";
import { createPaymentProvider } from "../apps/api/payment-provider.js";
import { createPaymentRepository } from "../database/payment-repository.js";
import { createApiServer } from "../apps/api/server.js";
import { loadConfig } from "../apps/api/config.js";

const transactionId = "11111111-1111-4111-8111-111111111111";

function paymentStore(kind = "sale", amountCents = 10_000) {
  let sequence = 0;
  let saved;
  return {
    async context() {
      return { existing: false, transaction: {
        id: transactionId, buyer_id: "buyer-1", status: "initiated", kind, amount_cents: amountCents,
      } };
    },
    async createIntent(input) {
      sequence += 1;
      saved = input;
      return {
        id: "22222222-2222-4222-8222-222222222222",
        transaction_id: input.transactionId, method: input.method,
        amount_cents: input.amountCents, platform_fee_cents: input.platformFeeCents,
        delivery_fee_cents: input.deliveryFeeCents, seller_amount_cents: input.sellerAmountCents,
        status: "provider_pending", checkout_payload: {},
      };
    },
    async attachProvider(input) {
      return {
        id: input.intentId, transaction_id: transactionId, method: "pix",
        amount_cents: saved.amountCents,
        platform_fee_cents: saved.platformFeeCents,
        delivery_fee_cents: saved.deliveryFeeCents,
        seller_amount_cents: saved.sellerAmountCents,
        status: input.status, checkout_payload: input.checkoutPayload,
      };
    },
    async markProviderFailure() {},
    get sequence() { return sequence; },
  };
}

const provider = {
  async createIntent() {
    return { providerReference: "provider-1", status: "pending", checkout: { qrCode: "safe-code" } };
  },
};

test("sale deducts eight percent from seller without charging product for freight", async () => {
  const result = await createPaymentService(paymentStore(), provider).createIntent("buyer-1", {
    transactionId, idempotencyKey: "payment-sale-0001", method: "pix",
  });
  assert.equal(result.intent.amountCents, 10000);
  assert.equal(result.intent.platformFeeCents, 800);
  assert.equal(result.intent.deliveryFeeCents, 0);
  assert.equal(result.intent.sellerAmountCents, 9200);
});

test("unsupported freight and exchange settlement cannot reach provider", async () => {
  let called = false;
  const remote = { async createIntent() { called = true; } };
  for (const [kind, deliveryRequested] of [["sale", true], ["exchange", false], ["donation", false]]) {
    const store = paymentStore(kind);
    await assert.rejects(createPaymentService(store, remote).createIntent("buyer-1", {
      transactionId, idempotencyKey: "payment-blocked-0001", method: "pix", deliveryRequested,
    }), e => e.code === "settlement_not_configured");
    assert.equal(store.sequence, 0);
  }
  assert.equal(called, false);
});

test("payment service refuses raw card data and requires provider tokenization", async () => {
  const service = createPaymentService(paymentStore(), provider);
  await assert.rejects(service.createIntent("buyer-1", {
    transactionId, idempotencyKey: "payment-card-raw-0001", method: "credit",
    cardNumber: "4111111111111111", cvv: "123",
  }), (error) => error.code === "raw_card_data_forbidden");
  await assert.rejects(service.createIntent("buyer-1", {
    transactionId, idempotencyKey: "payment-card-token-0001", method: "credit",
  }), (error) => error.code === "payment_token_required");
});

test("payment service rejects boleto as an unsupported method", async () => {
  const service = createPaymentService(paymentStore(), provider);
  await assert.rejects(service.createIntent("buyer-1", {
    transactionId, idempotencyKey: "payment-boleto-disabled-0001", method: "boleto",
  }), (error) => error.code === "invalid_payment_method" && error.status === 422);
});

test("payment service rejects debit card as an unsupported method", async () => {
  const service = createPaymentService(paymentStore(), provider);
  await assert.rejects(service.createIntent("buyer-1", {
    transactionId, idempotencyKey: "payment-debit-disabled-0001", method: "debit",
    paymentMethodToken: "token-that-must-not-be-used",
  }), (error) => error.code === "invalid_payment_method" && error.status === 422);
});

test("payment provider sends idempotent BRL intent and exact split without exposing credentials", async () => {
  const calls = [];
  const adapter = createPaymentProvider(loadConfig({
    NODE_ENV: "test",
    PAYMENT_PROVIDER_URL: "https://payments.example.test/api",
    PAYMENT_PROVIDER_SECRET: "payment-secret",
  }), {
    async fetchImpl(url, options) {
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify({
        reference: "remote-123", status: "pending", qrCode: "pix-code",
      }), { status: 201, headers: { "content-type": "application/json" } });
    },
  });
  const result = await adapter.createIntent({
    id: "intent-1", idempotencyKey: "payment-provider-0001", method: "pix",
    amountCents: 10_000, platformFeeCents: 800, deliveryFeeCents: 500, sellerAmountCents: 8_700,
  });
  assert.equal(result.providerReference, "remote-123");
  assert.equal(calls[0].options.headers.authorization, "Bearer payment-secret");
  assert.equal(calls[0].options.headers["idempotency-key"], "payment-provider-0001");
  const payload = JSON.parse(calls[0].options.body);
  assert.equal(payload.currency, "BRL");
  assert.deepEqual(payload.split, { platformCents: 800, deliveryCents: 500, sellerCents: 8_700 });
  assert.equal(payload.secret, undefined);
});

test("payment persistence updates transaction and audit atomically", async () => {
  const statements = [];
  const client = {
    async query(text, values) {
      statements.push({ text, values });
      if (/SELECT id FROM transactions/.test(text)) return { rows: [{ id: transactionId }] };
      if (/INSERT INTO payment_intents/.test(text)) return { rows: [{ id: "intent-1" }] };
      return { rows: [] };
    },
  };
  const repository = createPaymentRepository({
    async transaction(operation) { return operation(client); },
    async query() { return { rows: [] }; },
  });
  await repository.createIntent({
    transactionId, buyerId: "buyer-1", idempotencyKey: "payment-repository-0001",
    method: "pix", amountCents: 10_000, platformFeeCents: 800,
    deliveryFeeCents: 500, sellerAmountCents: 8_700,
  });
  assert.equal(statements.length, 5);
  assert.match(statements[0].text, /FOR UPDATE/);
  assert.match(statements[1].text, /SELECT id FROM payment_intents WHERE transaction_id/);
  assert.match(statements[2].text, /INSERT INTO payment_intents/);
  assert.match(statements[2].text, /ON CONFLICT \(idempotency_key\) DO NOTHING/);
  assert.match(statements[3].text, /status = 'payment_pending'/);
  assert.match(statements[4].text, /payment\.intent\.created/);
});

test("payment HTTP endpoint requires an authenticated buyer", async (context) => {
  const authService = { async session(token) { return token === "buyer" ? { id: "buyer-1" } : null; } };
  const paymentService = {
    async createIntent(buyerId) {
      return { intent: { id: "intent-1", buyerId }, reused: false };
    },
  };
  const server = createApiServer({
    config: loadConfig({ NODE_ENV: "test" }), authService, paymentService,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;

  const denied = await fetch(origin + "/v1/payments/intents", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  });
  assert.equal(denied.status, 401);
  const created = await fetch(origin + "/v1/payments/intents", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "fc_session=buyer" },
    body: JSON.stringify({ transactionId }),
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).intent.buyerId, "buyer-1");
});

test("payment configuration requires paired HTTPS credentials", () => {
  assert.throws(() => loadConfig({ PAYMENT_PROVIDER_URL: "https://payments.example.test" }), /configured together/);
  assert.throws(() => loadConfig({
    PAYMENT_PROVIDER_URL: "http://payments.example.test", PAYMENT_PROVIDER_SECRET: "secret",
  }), /must use HTTPS/);
});


test("payment webhook verifies HMAC signature and rejects tampering or stale replay", () => {
  const secret = "webhook-secret";
  const adapter = createPaymentProvider(loadConfig({
    NODE_ENV: "test", PAYMENT_WEBHOOK_SECRET: secret,
  }));
  const event = {
    id: "evt-1", type: "payment.paid", createdAt: "2026-08-03T12:00:00.000Z",
    data: { reference: "provider-1", amountCents: 10_000 },
  };
  const raw = Buffer.from(JSON.stringify(event));
  const timestamp = 1_786_276_800;
  const signature = createHmac("sha256", secret).update(`${timestamp}.`).update(raw).digest("hex");
  const verified = adapter.verifyWebhook({
    raw, timestamp: String(timestamp), signature: `v1=${signature}`,
    now: () => timestamp * 1000,
  });
  assert.equal(verified.id, "evt-1");
  assert.equal(verified.type, "payment.paid");
  assert.equal(verified.amountCents, 10_000);

  assert.throws(() => adapter.verifyWebhook({
    raw: Buffer.from(JSON.stringify({ ...event, data: { ...event.data, amountCents: 1 } })),
    timestamp: String(timestamp), signature: `v1=${signature}`, now: () => timestamp * 1000,
  }), (error) => error.code === "invalid_webhook_signature" && error.status === 401);
  assert.throws(() => adapter.verifyWebhook({
    raw, timestamp: String(timestamp), signature: `v1=${signature}`,
    now: () => (timestamp + 301) * 1000,
  }), (error) => error.code === "invalid_webhook_timestamp");
});

test("payment webhook ledger prevents replay and updates payment transaction and audit atomically", async () => {
  const statements = [];
  const client = {
    async query(text, values) {
      statements.push({ text, values });
      if (/INSERT INTO payment_webhook_events/.test(text)) return { rows: [{ id: "evt-1" }] };
      if (/SELECT p\.id/.test(text)) return { rows: [{
        id: "intent-1", transaction_id: transactionId, amount_cents: 10_000, status: "pending",
      }] };
      return { rows: [] };
    },
  };
  const repository = createPaymentRepository({
    async transaction(operation) { return operation(client); },
    async query() { return { rows: [] }; },
  });
  const result = await repository.processWebhook({
    id: "evt-1", type: "payment.refunded", providerReference: "provider-1",
    amountCents: 10_000, occurredAt: new Date(), payloadHash: Buffer.from("hash"),
  });
  assert.equal(result.status, "refunded");
  assert.equal(statements.length, 8);
  assert.match(statements[0].text, /ON CONFLICT \(id\) DO NOTHING/);
  assert.match(statements[3].text, /UPDATE payment_intents/);
  assert.deepEqual(statements[3].values, ["intent-1", "refunded"]);
  assert.match(statements[4].text, /UPDATE transactions/);
  assert.deepEqual(statements[4].values, [transactionId, "refunded"]);
  assert.match(statements[5].text, /operational_payment/);
  assert.match(statements[6].text, /operational_required_notice/);
  assert.deepEqual(JSON.parse(statements[6].values[1]), { channel: "email", event: "payment.refunded" });
  assert.match(statements[7].text, /payment\.webhook\.processed/);
});

test("duplicate financial webhook is acknowledged without repeating side effects", async () => {
  let calls = 0;
  const repository = createPaymentRepository({
    async transaction(operation) {
      return operation({ async query() { calls += 1; return { rows: calls===1?[]:[{payload_hash:Buffer.from("hash")}] }; } });
    },
    async query() { return { rows: [] }; },
  });
  const result = await repository.processWebhook({
    id: "evt-replayed", type: "payment.paid", providerReference: "provider-1",
    amountCents: 10_000, occurredAt: new Date(), payloadHash: Buffer.from("hash"),
  });
  assert.deepEqual(result, { duplicate: true });
  assert.equal(calls, 2);
});

test("signed payment webhook endpoint is public to the provider but never unsigned", async (context) => {
  const paymentService = {
    async processWebhook(event) { return { accepted: true, duplicate: false, status: event.type }; },
  };
  const paymentProvider = {
    verifyWebhook({ timestamp, signature }) {
      if (!timestamp || signature !== "valid") {
        const error = new Error("invalid");
        error.code = "invalid_webhook_signature";
        error.status = 401;
        throw error;
      }
      return { type: "payment.paid" };
    },
  };
  const server = createApiServer({
    config: loadConfig({ NODE_ENV: "test" }), paymentService, paymentProvider,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const body = JSON.stringify({ id: "evt-http" });

  const denied = await fetch(origin + "/v1/payments/webhooks", {
    method: "POST", headers: { "content-type": "application/json" }, body,
  });
  assert.equal(denied.status, 401);
  const accepted = await fetch(origin + "/v1/payments/webhooks", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-payment-timestamp": "123",
      "x-payment-signature": "valid",
    },
    body,
  });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).accepted, true);
});


test("payment provider creates a short-lived integrity-pinned tokenization session", async () => {
  const calls = [];
  const adapter = createPaymentProvider(loadConfig({
    NODE_ENV: "test",
    PAYMENT_PROVIDER_URL: "https://payments.example.test/api",
    PAYMENT_PROVIDER_SECRET: "payment-secret",
    PAYMENT_PROVIDER_SDK_URL: "https://cdn.payments.example.test/sdk.js",
    PAYMENT_PROVIDER_SDK_INTEGRITY: "sha384-dGVzdC1pbnRlZ3JpdHk=",
  }), {
    async fetchImpl(url, options) {
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify({
        clientToken: "short-lived-client-token-123",
        expiresAt: "2030-01-01T00:05:00.000Z",
      }), { status: 201, headers: { "content-type": "application/json" } });
    },
  });
  const session = await adapter.createTokenizationSession({ userId: "buyer-1" });
  assert.equal(session.sdkUrl, "https://cdn.payments.example.test/sdk.js");
  assert.match(session.sdkIntegrity, /^sha384-/);
  assert.equal(calls[0].options.headers.authorization, "Bearer payment-secret");
  assert.deepEqual(JSON.parse(calls[0].options.body), { customerReference: "buyer-1" });
});

test("tokenization session endpoint requires authentication and exposes no provider secret", async (context) => {
  const authService = { async session(token) { return token === "buyer" ? { id: "buyer-1" } : null; } };
  const paymentService = {
    async tokenizationSession(userId) {
      return {
        clientToken: "client-token", expiresAt: "2030-01-01T00:05:00.000Z",
        sdkUrl: "https://cdn.example.test/sdk.js", sdkIntegrity: "sha384-integrity", userId,
      };
    },
  };
  const server = createApiServer({
    config: loadConfig({ NODE_ENV: "test" }), authService, paymentService,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;

  assert.equal((await fetch(origin + "/v1/payments/tokenization-sessions", { method: "POST" })).status, 401);
  const response = await fetch(origin + "/v1/payments/tokenization-sessions", {
    method: "POST", headers: { cookie: "fc_session=buyer" },
  });
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.tokenization.userId, "buyer-1");
  assert.equal(JSON.stringify(payload).includes("payment-secret"), false);
});

test("payment SDK configuration requires paired HTTPS URL and SRI", () => {
  assert.throws(() => loadConfig({
    PAYMENT_PROVIDER_SDK_URL: "https://cdn.example.test/sdk.js",
  }), /configured together/);
  assert.throws(() => loadConfig({
    PAYMENT_PROVIDER_SDK_URL: "http://cdn.example.test/sdk.js",
    PAYMENT_PROVIDER_SDK_INTEGRITY: "sha384-integrity",
  }), /must use HTTPS/);
  assert.throws(() => loadConfig({
    PAYMENT_PROVIDER_SDK_URL: "https://cdn.example.test/sdk.js",
    PAYMENT_PROVIDER_SDK_INTEGRITY: "not-sri",
  }), /must use SRI/);
});


test("refund and dispute service authorizes the buyer and reuses idempotent cases", async () => {
  const calls = [];
  const repository = {
    async caseContext({ idempotencyKey }) {
      if (idempotencyKey === "existing-case-key-0001") {
        return { existing: true, paymentCase: { id: "case-existing", status: "submitted", requester_id:"buyer-1", payment_intent_id:"intent-1", kind:"refund", reason:"customer_request", details:"Produto não foi entregue no prazo combinado." } };
      }
      return { existing: false, intent: {
        id: "intent-1", provider_reference: "provider-payment-1",
        status: "paid", amount_cents: 10_000, wallet_amount_cents:0,provider_charge_cents:10_000,
      } };
    },
    async createCase(input) { calls.push(input); return { id: "case-1", ...input }; },
    async attachCaseProvider(input) { return { id: input.caseId, status: input.status, provider_reference: input.providerReference }; },
    async markCaseFailure() {},
  };
  const provider = {
    async createCase(input) {
      assert.equal(input.providerReference, "provider-payment-1");
      return { providerReference: "provider-case-1", status: "submitted" };
    },
  };
  const service = createPaymentService(repository, provider);
  const created = await service.createCase("buyer-1", "intent-1", "refund", {
    idempotencyKey: "new-refund-case-0001", reason: "customer_request",
    details: "Produto não foi entregue no prazo combinado.",
  });
  assert.equal(created.paymentCase.status, "submitted");
  assert.equal(calls[0].requesterId, "buyer-1");
  const reused = await service.createCase("buyer-1", "intent-1", "refund", {
    idempotencyKey: "existing-case-key-0001", reason: "customer_request",
    details: "Produto não foi entregue no prazo combinado.",
  });
  assert.equal(reused.reused, true);
  assert.equal(reused.paymentCase.id, "case-existing");
});

test("refund and dispute persistence creates case and audit in one transaction", async () => {
  const statements = [];
  const client = {
    async query(text, values) {
      statements.push({ text, values });
      if (/FOR UPDATE OF p/.test(text)) return { rows: [{ id:"intent-1",status:"paid",provider_reference:"provider-payment-1",amount_cents:10000,wallet_amount_cents:0,provider_charge_cents:10000 }] };
      if (/INSERT INTO payment_cases/.test(text)) return { rows: [{ id: "case-1", status: "provider_pending" }] };
      return { rows: [] };
    },
  };
  const repository = createPaymentRepository({
    async transaction(operation) { return operation(client); },
    async query() { return { rows: [] }; },
  });
  await repository.createCase({
    intentId: "intent-1", requesterId: "buyer-1", kind: "dispute",
    idempotencyKey: "dispute-repository-0001", reason: "not_received",
    details: "O produto não chegou e o rastreio não atualiza.",
    expectedProviderReference:"provider-payment-1",expectedAmountCents:10000,
  });
  assert.equal(statements.length, 5);
  assert.match(statements[0].text, /FOR UPDATE OF p/);
  assert.match(statements[1].text, /SELECT id FROM payment_cases/);
  assert.match(statements[2].text, /SELECT id FROM supported_cancellations/);
  assert.match(statements[3].text, /INSERT INTO payment_cases/);
  assert.match(statements[4].text, /INSERT INTO audit_events/);
  assert.equal(statements[4].values[1], "payment.dispute.requested");
  assert.equal(statements[4].values[3].includes("não chegou"), false);
});

test("payment provider submits cases with authentication and idempotency", async () => {
  const calls = [];
  const adapter = createPaymentProvider(loadConfig({
    NODE_ENV: "test",
    PAYMENT_PROVIDER_URL: "https://payments.example.test/api",
    PAYMENT_PROVIDER_SECRET: "payment-secret",
  }), {
    async fetchImpl(url, options) {
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify({
        reference: "remote-case-1", status: "under_review",
      }), { status: 201, headers: { "content-type": "application/json" } });
    },
  });
  const result = await adapter.createCase({
    caseId: "case-1", kind: "dispute", idempotencyKey: "provider-dispute-0001",
    providerReference: "provider-payment-1", reason: "not_received",
    details: "Produto não recebido.", amountCents: 10_000,
  });
  assert.equal(result.status, "under_review");
  assert.match(calls[0].url, /provider-payment-1\/disputes$/);
  assert.equal(calls[0].options.headers["idempotency-key"], "provider-dispute-0001");
  assert.equal(calls[0].options.headers.authorization, "Bearer payment-secret");
});

test("refund and dispute HTTP routes require the payment owner session", async (context) => {
  const authService = { async session(token) { return token === "buyer" ? { id: "buyer-1" } : null; } };
  const paymentService = {
    async createCase(userId, intentId, kind) {
      return { paymentCase: { id: "case-1", userId, intentId, kind }, reused: false };
    },
  };
  const server = createApiServer({
    config: loadConfig({ NODE_ENV: "test" }), authService, paymentService,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const url = origin + "/v1/payments/" + transactionId + "/refunds";
  assert.equal((await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 401);
  const response = await fetch(url, {
    method: "POST", headers: { "content-type": "application/json", cookie: "fc_session=buyer" }, body: "{}",
  });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.paymentCase.userId, "buyer-1");
  assert.equal(body.paymentCase.kind, "refund");
});



test("buyer-only checkout breakdown reconciles product, external freight, and both platform shares without charging", async () => {
  let remoteCalls = 0;
  const service = createPaymentService({
    async checkoutPreview({ buyerId, transactionId: requestedId }) {
      assert.equal(buyerId, "buyer-1");
      assert.equal(requestedId, transactionId);
      return {
        id: transactionId, status: "initiated", kind: "sale", amount_cents: 10000,
        quote_id: "22222222-2222-4222-8222-222222222222",
        quote_status: "confirmed", quote_confirmed_by: "buyer-1",
        quote_provider: "lalamove", base_freight_cents: 2000,
        freight_platform_fee_cents: 100, customer_total_cents: 2100,
        quote_expires_at: new Date(Date.now() + 60000),
      };
    },
  }, { async createIntent() { remoteCalls += 1; } });
  const result = await service.checkoutPreview("buyer-1", transactionId);
  assert.deepEqual(result.product, { amountCents: 10000, platformFeeCents: 800, sellerCents: 9200 });
  assert.equal(result.freight.partnerOrCourierCents, 2000);
  assert.equal(result.freight.platformFeeCents, 100);
  assert.equal(result.freight.customerTotalCents, 2100);
  assert.equal(result.freight.processingFeePayer, "customer");
  assert.equal(result.freight.providerProcessingFeeCents, null);
  assert.equal(result.freight.customerTotalWithProcessingCents, null);
  assert.equal(result.freight.processingFeeStatus, "unknown");
  assert.equal(result.totalCents, 12100);
  assert.equal(result.freightCheckoutBlocked, true);
  assert.equal(result.providerProcessingFeeCents, null);
  assert.equal(result.externalChargeCreated, false);
  assert.equal(result.product.sellerCents + result.product.platformFeeCents +
    result.freight.partnerOrCourierCents + result.freight.platformFeeCents, result.totalCents);
  assert.equal(remoteCalls, 0);
});

test("checkout breakdown rejects unconfirmed, expired, mispriced, or mismatched-owner freight", async () => {
  const quote = {
    id: transactionId, status: "initiated", kind: "sale", amount_cents: 10000,
    quote_id: "22222222-2222-4222-8222-222222222222",
    quote_status: "confirmed", quote_confirmed_by: "buyer-1",
    quote_provider: "fraldacycle_courier", base_freight_cents: 2000,
    freight_platform_fee_cents: 100, customer_total_cents: 2100,
    quote_expires_at: new Date(Date.now() + 60000),
  };
  for (const [mutated, code] of [
    [{ quote_status: "quoted" }, "delivery_quote_not_ready"],
    [{ quote_expires_at: new Date(Date.now() - 1000) }, "delivery_quote_not_ready"],
    [{ quote_confirmed_by: "other" }, "delivery_quote_not_ready"],
    [{ freight_platform_fee_cents: 0 }, "invalid_delivery_quote_total"],
    [{ customer_total_cents: 2099 }, "invalid_delivery_quote_total"],
  ]) {
    const service = createPaymentService({ checkoutPreview: async () => ({ ...quote, ...mutated }) }, {});
    await assert.rejects(service.checkoutPreview("buyer-1", transactionId), error => error.code === code);
  }
});

test("any active delivery quote blocks product-only intent even if client hides deliveryRequested", async () => {
  let charged = 0;
  const repository = paymentStore();
  repository.context = async () => ({ existing: false, transaction: {
    id: transactionId, buyer_id: "buyer-1", status: "initiated",
    kind: "sale", amount_cents: 10000, active_delivery_quote: true,
  } });
  const service = createPaymentService(repository, {
    async createIntent() { charged += 1; },
  });
  await assert.rejects(service.createIntent("buyer-1", {
    transactionId, idempotencyKey: "freight-bypass-disabled-0001", method: "pix",
    deliveryRequested: false,
  }), e => e.code === "settlement_not_configured");
  assert.equal(repository.sequence, 0);
  assert.equal(charged, 0);
});

test("checkout breakdown route requires authentication and does not expose cacheable buyer totals", async () => {
  const service = {
    async checkoutPreview(userId, id) { return { userId, transactionId: id, totalCents: 12100, externalChargeCreated: false }; },
  };
  const server = createApiServer({
    config: loadConfig({ NODE_ENV: "test" }),
    authService: { async session(token) { return token === "buyer" ? { id: "buyer-1" } : null; } },
    paymentService: service,
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/v1/transactions/${transactionId}/payment-breakdown`;
    const unauthorized = await fetch(url);
    assert.equal(unauthorized.status, 401);
    const authorized = await fetch(url, { headers: { cookie: "fc_session=buyer" } });
    assert.equal(authorized.status, 200);
    assert.equal(authorized.headers.get("cache-control"), "no-store");
    const body = await authorized.json();
    assert.equal(body.totalCents, 12100);
    assert.equal(body.userId, "buyer-1");
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("FC-418: repeated webhook identifier with changed content is rejected",async()=>{
  const calls=[];
  const repo=createPaymentRepository({transaction:async operation=>operation({async query(sql){calls.push(sql);return{rows:calls.length===1?[]:[{payload_hash:Buffer.from("original")}]}}})});
  const event={id:"same-event",type:"payment.paid",providerReference:"pay",amountCents:100,occurredAt:new Date(),payloadHash:Buffer.from("changed")};
  assert.deepEqual(await repo.processWebhook(event),{eventConflict:true});
  assert.equal(calls.length,2);
  assert.match(calls[1],/SELECT payload_hash/);
  const service=createPaymentService({async processWebhook(){return{eventConflict:true}}},{});
  await assert.rejects(service.processWebhook(event),e=>e.status===409&&e.code==="payment_event_conflict");
});
