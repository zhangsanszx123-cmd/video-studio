import assert from "node:assert/strict";
import test from "node:test";
import { isSpeechPermissionError, speechPermissionError } from "./speech-provider-error";

test("speech HTTP 403 gets an actionable permission message without authorising a retry", () => {
  assert.equal(isSpeechPermissionError(new Error("服务商请求失败（HTTP 403）")), true);
  assert.equal(isSpeechPermissionError(new Error("服务商请求失败（HTTP 429）")), false);
  assert.match(speechPermissionError, /豆包语音合成 3\.0/);
  assert.match(speechPermissionError, /继续生成/);
  assert.match(speechPermissionError, /继续复用/);
});
