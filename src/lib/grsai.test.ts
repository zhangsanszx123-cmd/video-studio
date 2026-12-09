import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { grsaiImagePayload, submitGrsaiImage, queryGrsaiImage, GRSAI_NODES } from "./grsai";
import { allowedImageUrl, rememberImageTask, ensureImageAsset, queryImageTask } from "./assets";
import { createProject, getProject, updateProject } from "./project-store";
import { normalizeConfig } from "./projects";
import { submitImageOnce } from "./image-submissions";

test("Grsai models, resolutions, provider isolation, persistent polling, download recovery and ambiguous submissions", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "studio-grsai-"));
  const names = ["VIDEO_STUDIO_DATA_DIR", "GRSAI_API_KEY", "GRSAI_BASE_URL"];
  const previous = Object.fromEntries(names.map(n => [n, process.env[n]]));
  Object.assign(process.env, { VIDEO_STUDIO_DATA_DIR: root, GRSAI_API_KEY: "mock-only", GRSAI_BASE_URL: GRSAI_NODES[0] });
  let submits = 0, queries = 0, downloads = 0, status = "running";
  t.mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
    const target = String(url);
    if (target.includes("aitohumanize.com")) {
      downloads++;
      assert.equal(new Headers(init?.headers).get("Authorization"), null);
      if (downloads === 1) throw new Error("temporary download failure");
      return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } });
    }
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer mock-only");
    if (target.endsWith("/v1/api/generate")) {
      submits++;
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, "gpt-image-2");
      assert.equal(body.replyType, "async");
      assert.equal(body.aspectRatio, "16:9");
      return Response.json({ id: "14-original-job", status: "running" });
    }
    assert.equal(target, `${GRSAI_NODES[0]}/v1/api/result?id=14-original-job`);
    queries++;
    return Response.json({ status, progress: 42, results: [{ url: "https://file1.aitohumanize.com/file/image.png" }] });
  });
  try {
    assert.equal(normalizeConfig({}).imageModel, "toapis:gpt-image-2");
    const project = await createProject({ config: { ratio: "16:9" } });
    assert.equal(project.config.imageModel, "grsai:gpt-image-2.6");
    await updateProject(project.id, { config: { ...project.config, imageModel: "toapis:gpt-image-2" } });
    assert.equal((await getProject(project.id)).config.imageModel, "toapis:gpt-image-2");
    for (const model of ["gpt-image-2", "gpt-image-2.5", "gpt-image-2.6"]) {
      assert.equal(grsaiImagePayload(model, "scene", "9:16", "1k").aspectRatio, "9:16");
      assert.throws(() => grsaiImagePayload(model, "scene", "16:9", "2k"));
    }
    for (const bad of ["http://file1.aitohumanize.com/a", "https://aitohumanize.com.evil.example/a", "https://user:secret@file1.aitohumanize.com/a", "https://localhost/a"]) assert.throws(() => allowedImageUrl(bad, "grsai_cn_original"));
    assert.throws(() => allowedImageUrl("https://file1.aitohumanize.com/a"));
    assert.throws(() => allowedImageUrl("https://files.toapis.xyz/a", "grsai_cn_original"));
    const payload = grsaiImagePayload("gpt-image-2", "scene", "16:9", "1k");
    const input = { projectId: project.id, shotId: 1, previousTaskId: "", payload: JSON.stringify({ provider: "grsai", ...payload }) };
    const id = await submitImageOnce(input, () => submitGrsaiImage(payload));
    assert.equal(await submitImageOnce(input, () => submitGrsaiImage(payload)), id);
    assert.equal(submits, 1);
    await assert.rejects(queryImageTask(id));
    await rememberImageTask(id);
    process.env.GRSAI_BASE_URL = GRSAI_NODES[1];
    assert.equal((await queryImageTask(id)).status, "processing");
    for (const terminal of ["violation", "failed"]) { status = terminal; assert.equal((await queryGrsaiImage(id)).status, "failed"); }
    status = "unexpected";
    await assert.rejects(queryGrsaiImage(id));
    status = "succeeded";
    await assert.rejects(ensureImageAsset(id));
    const count = queries;
    await rememberImageTask(id);
    const file = await ensureImageAsset(id);
    assert.equal((await readFile(file)).length, 4);
    assert.equal(queries, count);
    assert.equal(submits, 1);
    let attempts = 0;
    const lost = () => { attempts++; throw new Error("response lost"); };
    await assert.rejects(submitImageOnce({ ...input, shotId: 2 }, lost));
    await assert.rejects(submitImageOnce({ ...input, shotId: 2 }, lost));
    assert.equal(attempts, 1);
  } finally {
    for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
    await rm(root, { recursive: true, force: true });
  }
});
