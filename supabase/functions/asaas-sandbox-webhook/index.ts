const TOKEN_SHA256 = "bf153272631aed35219b357bb27b4f8564c2f44ac058f1ff378845a16f381c24";
const MAX_BODY_BYTES = 64 * 1024;
const encoder = new TextEncoder();
const TRANSFER_EVENTS = new Set(["TRANSFER_PENDING", "TRANSFER_DONE", "TRANSFER_FAILED", "TRANSFER_CANCELLED"]);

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
  const suppliedHash = await sha256(request.headers.get("asaas-access-token") ?? "");
  if (suppliedHash !== TOKEN_SHA256) return json(401, { ok: false, code: "unauthenticated" });

  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.byteLength === 0 || raw.byteLength > MAX_BODY_BYTES) return json(400, { ok: false, code: "invalid_body_size" });

  let payload: { id?: unknown; event?: unknown; payment?: { id?: unknown }; transfer?: { id?: unknown } };
  try { payload = JSON.parse(new TextDecoder().decode(raw)); }
  catch { return json(400, { ok: false, code: "invalid_payload" }); }
  if (typeof payload.id !== "string" || !payload.id || typeof payload.event !== "string") {
    return json(400, { ok: false, code: "invalid_event" });
  }

  const isRefund = payload.event === "PAYMENT_REFUNDED" && typeof payload.payment?.id === "string" && !!payload.payment.id;
  const isTransfer = TRANSFER_EVENTS.has(payload.event) && typeof payload.transfer?.id === "string" && !!payload.transfer.id;
  if (!isRefund && !isTransfer) return json(202, { ok: true, ignored: true, financialTransitionAllowed: false });

  const row = isRefund
    ? { event_id: payload.id, event_type: payload.event, payment_id: payload.payment!.id, candidate: "payment_refund_candidate", payload_sha256: await sha256(raw) }
    : { event_id: payload.id, event_type: payload.event, transfer_id: payload.transfer!.id, candidate: "transfer_lifecycle_candidate", payload_sha256: await sha256(raw) };
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const write = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/asaas_webhook_inbox`, {
    method: "POST",
    headers: { "content-type": "application/json", "apikey": serviceKey, "authorization": `Bearer ${serviceKey}`, "prefer": "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(row),
  });
  if (!write.ok) return json(503, { ok: false, code: "inbox_unavailable" });
  const rows = await write.json();
  return json(200, { ok: true, accepted: true, duplicate: Array.isArray(rows) && rows.length === 0, financialTransitionAllowed: false });
});
