import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { assetDirectory } from "./assets";
import { douyinTaskFor, douyinUploadSource, startDouyinTask } from "./douyin-publish";
import { createProject } from "./project-store";
import { inWorkspace } from "./studio-data";
import { jobPath, writeJob, type VideoJob } from "./video-jobs";

test("the Douyin assistant validates the final export and reuses a concurrent start", async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), "studio-douyin-"));
  const previous = process.env.VIDEO_STUDIO_DATA_DIR;
  const previousHome = process.env.YINGKE_LOCAL_HOME;
  process.env.VIDEO_STUDIO_DATA_DIR = root;
  process.env.YINGKE_LOCAL_HOME = root;
  t.after(async () => {
    if (previous === undefined) delete process.env.VIDEO_STUDIO_DATA_DIR;
    else process.env.VIDEO_STUDIO_DATA_DIR = previous;
    if (previousHome === undefined) delete process.env.YINGKE_LOCAL_HOME;
    else process.env.YINGKE_LOCAL_HOME = previousHome;
    await rm(root, { recursive: true, force: true });
  });
  const owner = { id: randomUUID(), legacyWorkspace: false };
  const jobId = randomUUID();
  const project = await inWorkspace(owner, async () => {
    const coverJobId = randomUUID();
    const project = await createProject({ name: "测试项目", finalVideoId: jobId, covers: { jobId: coverJobId, tasks: { "3:4": "current-cover" } }, publish: { titles: ["标题一", "标题二"], selected: 1, description: "简介", hashtags: ["话题"] } });
    const render = { id: jobId, projectId: project.id, kind: "final", status: "completed" } as VideoJob;
    writeJob({ ...render, status: "rendering" });
    await writeFile(jobPath(jobId, "mp4"), "test-only");
    await assert.rejects(douyinUploadSource(project.id, jobId));
    writeJob({ ...render, projectId: randomUUID() });
    await assert.rejects(douyinUploadSource(project.id, jobId));
    writeJob(render);
    const cover = { ...render, id: coverJobId, kind: "covers" as const };
    const wide = jobPath(coverJobId, "cover-4x3.png");
    await writeFile(wide, "legacy cover fixture");
    writeJob({ ...cover, projectId: randomUUID() });
    await mkdir(assetDirectory(), { recursive: true });
    const portrait = path.join(assetDirectory(), "current-cover.png");
    await writeFile(portrait, "current cover fixture");
    assert.deepEqual((await douyinUploadSource(project.id, jobId)).covers, { "3:4": portrait });
    writeJob(cover);
    assert.deepEqual(await douyinUploadSource(project.id, jobId), {
      file: jobPath(jobId, "mp4"), title: "标题二", description: "简介", hashtags: ["话题"], covers: { "3:4": portrait, "4:3": wide },
    });
    await assert.rejects(douyinUploadSource(project.id, "../settings"));
    return project;
  });
  await assert.rejects(inWorkspace({ id: randomUUID(), legacyWorkspace: false }, () => douyinUploadSource(project.id, jobId)));

  const launched = Promise.withResolvers<void>();
  const launch = t.mock.method(chromium, "launchPersistentContext", async () => {
    launched.resolve();
    throw new Error("Test only. Chrome does not start.");
  });
  await inWorkspace(owner, async () => {
    const [first, repeat, foreign] = await Promise.all([
      startDouyinTask(project.id, jobId),
      startDouyinTask(project.id, jobId),
      startDouyinTask(randomUUID(), jobId),
    ]);
    assert.deepEqual(first, { jobId, status: "opening", active: true });
    assert.deepEqual(repeat, first);
    assert.equal(foreign, null);
    await launched.promise;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(launch.mock.callCount(), 1);
    assert.deepEqual(douyinTaskFor(project.id), { jobId, status: "failed", active: false });
  });
});
