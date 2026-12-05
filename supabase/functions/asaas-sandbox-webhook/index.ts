const TOKEN_SHA256 = "dcaabbd1f6aa9403ee8608e9af2f9fd58974a35611b7d651b984f0066897bdcd";
const MAX_BODY_BYTES = 64 * 1024;
const encoder = new TextEncoder();

function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}
async function sha256(value: Uint8Array | string) {
  return hex(await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value));
}
function json(status: number, value: Record<string, unknown>) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

Deno.serve(async request => {
  if (request.method !== "POST") return json(405, { ok: false, code: "method_not_allowed" });

  const supplied = request.headers.get("asaas-access-token") ?? "";
  const suppliedHash = await sha256(supplied);
  if (suppliedHash !== TOKEN_SHA256) return json(401, { ok: false, code: "unauthenticated" });

  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.byteLength === 0 || raw.byteLength > MAX_BODY_BYTES) return json(400, { ok: false, code: "invalid_body_size" });

  let payload: { id?: unknown; event?: unknown; payment?: { id?: unknown } };
  try { payload = JSON.parse(new TextDecoder().decode(raw)); }
  catch { return json(400, { ok: false, code: "invalid_payload" }); }

  if (typeof payload.id !== "string" || !payload.id || typeof payload.payment?.id !== "string" || !payload.payment.id) {
    return json(400, { ok: false, code: "invalid_event" });
  }
  // FC-534 accepts only the completed synthetic refund event. It cannot create
  // balances, payments, splits, subscriptions or local financial transitions.
  if (payload.event !== "PAYMENT_REFUNDED") return json(202, { ok: true, ignored: true });

  const write = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/asaas_webhook_inbox`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "apikey": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      "authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""}`,
      "prefer": "resolution=ignore-duplicates,return=representation",
    },
    body: JSON.stringify({
      event_id: payload.id,
      event_type: payload.event,
      payment_id: payload.payment.id,
      candidate: "payment_refund_candidate",
      payload_sha256: await sha256(raw),
    }),
  });
  if (!write.ok) return json(503, { ok: false, code: "inbox_unavailable" });
  const rows = await write.json();
  return json(200, { ok: true, accepted: true, duplicate: Array.isArray(rows) && rows.length === 0, financialTransitionAllowed: false });
});
