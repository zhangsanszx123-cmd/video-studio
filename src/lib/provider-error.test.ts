import { test } from "node:test";
import assert from "node:assert/strict";
import { providerFailure } from "./provider-error";
import { providerFetch } from "./providers";

test("upstream errors explain known failures without echoing secrets, URLs or source text", async () => {
  for (const [code, message, expected] of [
    ["insufficient_quota", "balance too low", /余额/],
    ["invalid_api_key", "wrong key", /密钥/],
    ["model_not_found", "unknown model", /模型.*不可用/],
    ["access_denied", "not permitted", /权限/],
    ["rate_limit_exceeded", "slow down", /频率/],
    ["invalid_request_error", "stream is not supported", /流式/],
    ["invalid_request_error", "invalid parameter", /参数或格式/],
    ["unclassified", "sensitive source text", /控制台/],
  ] as const) {
    const error = await providerFailure(Response.json({ error: { code, message: `${message} sk-secret https://internal.example sensitive source text` } }, { status: 400 }), "Grsai ");
    assert.match(error.message, expected);
    assert.doesNotMatch(error.message, /sk-secret|internal.example|sensitive source text/);
  }
  assert.match((await providerFailure(new Response("not JSON", { status: 502 }))).message, /HTTP 502/);
});

test("an HTTP 400 produces one request and never silently retries or switches model", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ error: { message: "stream is not supported" } }, { status: 400 }); });
  await assert.rejects(providerFetch("https://grsai.dakka.com.cn/v1/chat/completions", { method: "POST", body: "{}" }), /Grsai.*流式/);
  assert.equal(calls, 1);
});
