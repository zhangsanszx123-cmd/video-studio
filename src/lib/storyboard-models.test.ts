import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeConfig } from "./projects";
import { storyboardResponse } from "./storyboard-response";
import { DEFAULT_STORYBOARD_MODEL, storyboardModels } from "./storyboard-models";

test("project settings preserve supported models and default legacy/invalid selections", () => {
  for (const { id } of storyboardModels) assert.equal(normalizeConfig({ storyboardModel: id }).storyboardModel, id);
  for (const value of [undefined, {}, { storyboardModel: "unknown" }]) assert.equal(normalizeConfig(value).storyboardModel, DEFAULT_STORYBOARD_MODEL);
});

test("selected storyboard model reaches the provider on both initial generation and validation retry", async t => {
  const previous = process.env.TOAPIS_API_KEY;
  const previousGrsai = process.env.GRSAI_API_KEY;
  process.env.TOAPIS_API_KEY = "mock-only";
  process.env.GRSAI_API_KEY = "mock-grsai";
  t.after(() => { if (previousGrsai === undefined) delete process.env.GRSAI_API_KEY; else process.env.GRSAI_API_KEY = previousGrsai; });
  t.after(() => { if (previous === undefined) delete process.env.TOAPIS_API_KEY; else process.env.TOAPIS_API_KEY = previous; });
  const sent: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    const grsai = String(_url).includes("grsai");
    assert.equal(new Headers(init.headers).get("Authorization"), grsai ? "Bearer mock-grsai" : "Bearer mock-only");
    sent.push(JSON.parse(String(init.body)).model);
    const content = sent.length % 2 ? "invalid json" : JSON.stringify({ title: "决定", shots: [{ narration: "先看清楚，再做决定。", imagePrompt: "窗边一个人放下手中的信" }] });
    return Response.json({ choices: [{ message: { content } }] });
  });
  for (const { id } of storyboardModels) {
    const response = await storyboardResponse(new Request("http://localhost/api/storyboard", { method: "POST", body: JSON.stringify({ text: "先看清楚，再做决定。", storyboardModel: id }) }));
    assert.match(await response.text(), /"type":"result"/);
    assert.deepEqual(sent.slice(-2), [id.replace(/^grsai:/, ""), id.replace(/^grsai:/, "")]);
  }
});

test("unsupported model is rejected before any provider request", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; throw new Error("unexpected request"); });
  const response = await storyboardResponse(new Request("http://localhost/api/storyboard", { method: "POST", body: JSON.stringify({ text: "测试", storyboardModel: "unknown" }) }));
  assert.equal(response.status, 400);
  assert.equal(calls, 0);
});
