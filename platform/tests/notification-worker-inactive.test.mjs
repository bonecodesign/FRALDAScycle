import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("unconfigured notification CLI exits without opening the database", () => {
  const worker = fileURLToPath(new URL("../workers/notifications.js", import.meta.url));
  const result = spawnSync(process.execPath, [worker], {
    env: { NODE_ENV: "test" },
    encoding: "utf8",
    timeout: 15000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Notification transport inactive; queue preserved/);
  assert.equal(result.stderr, "");
});
