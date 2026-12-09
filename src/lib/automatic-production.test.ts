import assert from "node:assert/strict";
import test from "node:test";
import { runAutomaticProduction } from "./automatic-production";
import { defaultConfig, defaultRender, emptyMeta, normalizeShot, type Project } from "./projects";

const narration = "这是完整的口播原文。";
const shot = normalizeShot({ id: 1, narration, imagePrompt: "一个镜头" }, 0);
const video = { id: "render-1", status: "completed", progress: 100, hasCover: true };

function draft() {
  let project: Project = {
    id: "project-1", name: "测试项目", text: narration, config: { ...defaultConfig },
    render: defaultRender, meta: emptyMeta, shots: [], tasks: {},
    step: 1, createdAt: 0, updatedAt: 0, generationMode: "automatic",
  };
  return {
    getProject: () => project,
    checkpoint: async (patch: Partial<Project> | ((p: Project) => Partial<Project>)) => {
      project = { ...project, ...(typeof patch === "function" ? patch(project) : patch) };
    },
    report: () => {},
    signal: new AbortController().signal,
  };
}

test("automatic production resumes after a cover submission error and reuses saved materials", async t => {
  const state = draft();
  const submissions: string[] = [];
  let rejectLandscape = true;
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (init?.method === "POST") submissions.push(body.ratio && url === "/api/covers" ? body.ratio : url);
    switch (url) {
      case "/api/storyboard":
        assert.equal(body.text, narration);
        assert.equal(body.imageModel, defaultConfig.imageModel);
        return new Response(JSON.stringify({ type: "result", shots: [shot], meta: { ...emptyMeta, title: "测试标题" } }) + "\n");
      case "/api/images":
        assert.equal(body.previousTaskId, "");
        return Response.json({ id: "shot-1" });
      case "/api/speech":
        assert.equal(body.text, narration);
        assert.equal(body.speed, defaultConfig.speechSpeed);
        return new Response("audio", { headers: { "X-Speech-Id": "speech-1" } });
      case "/api/videos/final":
      case "/api/videos/render-1":
        return Response.json(video);
      case "/api/publish-copy":
        return Response.json({ titles: ["测试标题"], description: "简介", hashtags: ["知识"] });
      case "/api/covers":
        assert.equal(body.shotId, shot.id);
        assert.equal(body.previousTaskId, "");
        if (body.ratio === "4:3" && rejectLandscape) return Response.json({ error: "暂时失败" }, { status: 503 });
        return Response.json({ id: body.ratio === "3:4" ? "portrait" : "landscape" });
      case "/api/images/shot-1":
      case "/api/images/portrait":
      case "/api/images/landscape":
        return Response.json({ status: "completed", url: "/image.png" });
      default:
        throw new Error(`Unexpected endpoint ${url}`);
    }
  });
  await assert.rejects(runAutomaticProduction(state), /暂时失败/);
  assert.deepEqual(state.getProject().covers?.tasks, { "3:4": "portrait" });
  assert.equal(state.getProject().finalVideoId, video.id);
  rejectLandscape = false;
  submissions.length = 0;
  await runAutomaticProduction(state);
  assert.deepEqual(submissions, ["4:3"]);
  assert.deepEqual(state.getProject().covers?.tasks, { "3:4": "portrait", "4:3": "landscape" });
});

test("automatic production stops at a failed image without submitting a replacement", async t => {
  const state = draft();
  await state.checkpoint({ shots: [shot], tasks: { 1: "failed-image" } });
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "/api/images/failed-image");
    return Response.json({ status: "failed" });
  });
  await assert.rejects(runAutomaticProduction(state), /分镜 1生成失败/);
  assert.deepEqual(fetch.mock.calls.map(call => call.arguments[0]), ["/api/images/failed-image"]);
});
