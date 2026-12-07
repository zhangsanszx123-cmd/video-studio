import assert from "node:assert/strict";
import { test } from "node:test";
import { imageFailed, queryImageState } from "./client";
import { shotsNeedingImages, submitImageBatch } from "./image-production";
import { IMAGE_CLIENT_QUERY_MS, IMAGE_DOWNLOAD_MS, IMAGE_PROVIDER_QUERY_MS } from "./image-timeouts";
import { defaultConfig, defaultRender, emptyMeta, type Project } from "./projects";

test("query errors and incomplete downloads re-query the original task and never become paid retries", async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url);
    if (calls.length === 1) throw new TypeError("fetch failed");
    return Response.json(calls.length === 2 ? { status: "completed", progress: 100 } : { status: "completed", progress: 100, url: "/api/assets/existing-task" });
  });
  const project: Project = { id: "project", name: "test", text: "甲", shots: [{ id: 1, narration: "甲", imagePrompt: "甲", camera: "", transition: "cut", shotType: "中景", motion: "push", keywords: [], emotion: "" }], tasks: { 1: "existing-task" }, config: defaultConfig, render: defaultRender, meta: emptyMeta, step: 2, createdAt: 0, updatedAt: 0 };
  for (let i = 0; i < 2; i++) {
    const state = await queryImageState("existing-task");
    assert.equal(state.status, "query_error");
    assert.equal(imageFailed(state), false);
    assert.deepEqual(shotsNeedingImages(project, { "existing-task": state }), []);
  }
  assert.equal((await queryImageState("existing-task")).status, "completed");
  assert.deepEqual(calls, Array(3).fill("/api/images/existing-task"));
  assert.equal(imageFailed({ status: "failed", progress: 0 }), true);
  assert.deepEqual(shotsNeedingImages(project, { "existing-task": { status: "failed", progress: 0 } }), []);
});

test("image queries allow the server query plus download budget", async t => {
  assert.ok(IMAGE_CLIENT_QUERY_MS > IMAGE_PROVIDER_QUERY_MS + IMAGE_DOWNLOAD_MS);
  const durations: number[] = [];
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", (ms: number) => { durations.push(ms); return timeout(ms); });
  t.mock.method(globalThis, "fetch", async () => Response.json({ status: "processing", progress: 25 }));
  await queryImageState("slow-download");
  assert.deepEqual(durations, [IMAGE_CLIENT_QUERY_MS]);
});

test("a failed batch request cannot discard a slower successful paid task", async () => {
  let finish!: (id: string) => void;
  const slow = new Promise<string>(resolve => { finish = resolve; });
  const remembered: string[] = [];
  let finished = false;
  const batch = submitImageBatch([1, 2], async shot => { if (shot === 1) throw new Error("request lost"); return slow; }, async (_shot, id) => { remembered.push(id); });
  const checked = assert.rejects(batch, /request lost/).then(() => { finished = true; });
  await Promise.resolve();
  assert.equal(finished, false);
  finish("accepted-task");
  await checked;
  assert.deepEqual(remembered, ["accepted-task"]);
});
