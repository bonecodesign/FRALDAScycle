import { classifySandboxEvent } from "./event-candidate.mjs";
const TOKEN_SHA256 = "bf153272631aed35219b357bb27b4f8564c2f44ac058f1ff378845a16f381c24";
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
  const suppliedHash = await sha256(request.headers.get("asaas-access-token") ?? "");
  if (suppliedHash !== TOKEN_SHA256) return json(401, { ok: false, code: "unauthenticated" });

  let raw: Uint8Array;
  try { raw = new Uint8Array(await request.arrayBuffer()); }
  catch { return json(400, { ok: false, code: "invalid_payload" }); }
  if (raw.byteLength === 0 || raw.byteLength > MAX_BODY_BYTES) return json(400, { ok: false, code: "invalid_body_size" });

  let payload: { id?: unknown; event?: unknown; payment?: { id?: unknown }; transfer?: { id?: unknown } };
  try { payload = JSON.parse(new TextDecoder().decode(raw)); }
  catch { return json(400, { ok: false, code: "invalid_payload" }); }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload) || typeof payload.id !== "string" || !payload.id || typeof payload.event !== "string") {
    return json(400, { ok: false, code: "invalid_event" });
  }

  const classified = classifySandboxEvent(payload);
  if (classified.kind === "invalid") return json(400, { ok: false, code: "invalid_financial_subject" });
  if (classified.kind === "ignored") return json(202, { ok: true, ignored: true, financialTransitionAllowed: false });
  const row = { ...classified.row, payload_sha256: await sha256(raw) };
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const serviceUrl = Deno.env.get("SUPABASE_URL") ?? "";
    if (!serviceKey || !serviceUrl) return json(503, { ok: false, code: "inbox_unavailable" });
    const write = await fetch(`${serviceUrl}/rest/v1/asaas_webhook_inbox`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { "content-type": "application/json", "apikey": serviceKey, "authorization": `Bearer ${serviceKey}`, "prefer": "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify(row),
    });
    if (!write.ok) return json(503, { ok: false, code: "inbox_unavailable" });
    const rows = await write.json();
    if (!Array.isArray(rows) || rows.length > 1) return json(503, { ok: false, code: "inbox_unavailable" });
    if (rows.length === 1 && rows[0]?.event_id !== row.event_id) return json(503, { ok: false, code: "inbox_unavailable" });
    return json(200, { ok: true, accepted: true, duplicate: rows.length === 0, financialTransitionAllowed: false });
  } catch {
    return json(503, { ok: false, code: "inbox_unavailable" });
  }
});
