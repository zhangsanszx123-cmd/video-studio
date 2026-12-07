import assert from "node:assert/strict";
import { test } from "node:test";
import { storyboardResponse } from "./storyboard-response";
import { streamStoryboard } from "./client";
import { STORYBOARD_IDLE_MS } from "./storyboard-timeout";

const text = "先看清楚，再做决定。";
const storyboard = { title: "看清楚再决定", shots: [{ narration: text, imagePrompt: "窗边一个人放下手中的信" }] };
const encode = (event: string) => new TextEncoder().encode(`data: ${event}\n\n`);

test("an active storyboard stream survives the old cutoff and finishes on DONE without waiting for the connection to close", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const previousKey = process.env.TOAPIS_API_KEY;
  process.env.TOAPIS_API_KEY = "mock-only";
  t.after(() => { if (previousKey === undefined) delete process.env.TOAPIS_API_KEY; else process.env.TOAPIS_API_KEY = previousKey; });
  let upstream!: ReadableStreamDefaultController<Uint8Array>;
  let signal: AbortSignal | null | undefined;
  const source = new ReadableStream<Uint8Array>({ start(controller) { upstream = controller; } });
  t.mock.method(globalThis, "fetch", async (_url: string, init?: RequestInit) => {
    signal = init?.signal;
    return new Response(source, { headers: { "Content-Type": "text/event-stream" } });
  });

  const result = await storyboardResponse(new Request("http://localhost/api/storyboard", { method: "POST", body: JSON.stringify({ text }) }));
  const response = result.body!.getReader();
  await response.read();
  t.mock.timers.tick(STORYBOARD_IDLE_MS - 60_000);
  upstream.enqueue(encode(JSON.stringify({ choices: [{ delta: { reasoning_content: "构思" } }] })));
  const progress = await response.read();
  const planning = JSON.parse(new TextDecoder().decode(progress.value));
  assert.equal(planning.phase, "planning");
  assert.equal(planning.elapsedSeconds > 0, true);
  assert.equal(planning.stage.includes("已思考"), false);
  assert.deepEqual(planning.drafts, []);
  t.mock.timers.tick(120_000);
  assert.equal(signal?.aborted, false);
  upstream.enqueue(encode(JSON.stringify({ choices: [{ delta: { content: JSON.stringify(storyboard) } }] })));
  upstream.enqueue(encode("[DONE]"));
  let output = "";
  for (;;) {
    const { done, value } = await response.read();
    if (done) break;
    output += new TextDecoder().decode(value);
  }
  const events = output.trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(events.find(event => event.phase === "writing").drafts, [text]);
  assert.equal(events.some(event => event.phase === "validating"), true);
  assert.match(output, /"type":"result"/);
  assert.match(output, /先看清楚，再做决定/);
});

test("a browser timeout shows a storyboard-specific message", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); });
  await assert.rejects(streamStoryboard({ text }, () => {}), /拆分分镜等待超时/);
});
