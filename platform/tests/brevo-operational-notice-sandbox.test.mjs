import test from "node:test";
import assert from "node:assert/strict";
import { buildOperationalNotice, operationalNoticeEvents, probeBrevoSandbox } from "../tools/brevo-operational-notice-sandbox.mjs";

const options = { event: "payment.paid", sender: "sender@example.com", credential: "fixture" };

test("all 13 operational categories have distinct minimal templates", () => {
  assert.equal(operationalNoticeEvents.length, 13);
  assert.equal(new Set(operationalNoticeEvents.map(event => buildOperationalNotice(event).subject)).size, 13);
  for (const event of operationalNoticeEvents) {
    const notice = buildOperationalNotice(event);
    assert.deepEqual(Object.keys(notice).sort(), ["subject", "textContent"]);
    assert.match(notice.textContent, /FraldaCycle/);
  }
  assert.throws(() => buildOperationalNotice("toString"), /Unsupported/);
  assert.throws(() => buildOperationalNotice("child_profile_age_limit_closed"), /Unsupported/);
});

test("sandbox probe can only submit fixed synthetic recipient and mandatory drop header", async () => {
  const result = await probeBrevoSandbox({...options, recipient: "other@example.com", headers: {}}, async (url, init) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(init.redirect, "error");
    assert.equal(init.method, "POST");
    const body = JSON.parse(init.body);
    assert.deepEqual(body.to, [{ email: "recipient@example.com" }]);
    assert.deepEqual(body.headers, { "X-Sib-Sandbox": "drop" });
    assert.deepEqual(Object.keys(body).sort(), ["headers", "sender", "subject", "textContent", "to"]);
    return { status: 201 };
  });
  assert.deepEqual(result, { sandboxAccepted: true, delivered: false, event: "payment.paid" });
});

test("invalid inputs cannot invoke transport", async () => {
  const never = async () => assert.fail("unexpected outbound request");
  await assert.rejects(probeBrevoSandbox({...options, event: "unknown"}, never), /Unsupported/);
  await assert.rejects(probeBrevoSandbox({...options, sender: "invalid"}, never), /sender and credential/);
  await assert.rejects(probeBrevoSandbox({...options, credential: ""}, never), /sender and credential/);
});

test("rejections and transport errors remain generic and cannot claim delivery", async () => {
  for (const status of [200, 400, 401, 429, 500]) {
    await assert.rejects(probeBrevoSandbox(options, async () => ({ status })), /did not accept/);
  }
  await assert.rejects(probeBrevoSandbox(options, async () => { throw new Error("private detail"); }), { message: "Brevo sandbox request failed" });
});
