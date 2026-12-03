import { test } from "node:test";
import assert from "node:assert/strict";
import { withLock } from "./lock";

test("withLock runs tasks for one key strictly in order and survives failures", async () => {
  const order: string[] = [];
  const slow = withLock("k", async () => { order.push("a-start"); await new Promise(r => setTimeout(r, 30)); order.push("a-end"); });
  const failing = withLock("k", async () => { order.push("b"); throw new Error("boom"); });
  const after = withLock("k", async () => { order.push("c"); return 1; });
  await slow;
  await assert.rejects(failing, /boom/);
  assert.equal(await after, 1);
  assert.deepEqual(order, ["a-start", "a-end", "b", "c"]);
});
