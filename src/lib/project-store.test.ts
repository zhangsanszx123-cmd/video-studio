import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

let dataDir = "";
let store: typeof import("./project-store");
const projectFile = (id: string) => path.join(dataDir, "projects", `${id}.json`);

before(async () => {
  // Must be set before project-store is imported; it resolves its directory at load time.
  dataDir = await mkdtemp(path.join(tmpdir(), "video-studio-test-"));
  process.env.VIDEO_STUDIO_DATA_DIR = dataDir;
  store = await import("./project-store");
});
after(async () => { await rm(dataDir, { recursive: true, force: true }); });

test("deleting a project removes it permanently without leaving a trash copy or log", async () => {
  const project = await store.createProject({ name: "待删除", text: "一句文案。" });
  assert.ok(existsSync(projectFile(project.id)));
  await store.deleteProject(project.id);
  assert.equal(existsSync(projectFile(project.id)), false);
  await assert.rejects(store.getProject(project.id));
  await assert.rejects(store.deleteProject(project.id), "second delete reports a missing project");
  assert.deepEqual((await readdir(dataDir)).sort(), ["projects"], "nothing but the projects directory is created");
});

test("concurrent saves are serialised and a stale revision is rejected", async () => {
  const project = await store.createProject({ name: "并发", text: "一" });
  assert.equal(project.revision, 0);
  const [a, b] = await Promise.all([
    store.updateProject(project.id, { name: "甲", revision: 0 }).then(p => p, e => e),
    store.updateProject(project.id, { text: "乙", revision: 0 }).then(p => p, e => e),
  ]);
  const results = [a, b];
  assert.equal(results.filter(r => r instanceof store.ConflictError).length, 1, "exactly one writer wins");
  const saved = await store.getProject(project.id);
  assert.equal(saved.revision, 1);
  const next = await store.updateProject(project.id, { name: "丙", revision: 1 });
  assert.equal(next.revision, 2);
  await assert.rejects(store.updateProject(project.id, { name: "旧", revision: 1 }), store.ConflictError);
  assert.equal((await store.updateProject(project.id, { name: "无版本" })).revision, 3, "clients without a revision still save");
});

test("discardEmptyProject only drops untouched projects", async () => {
  const empty = await store.createProject({ name: "新项目 1" });
  const used = await store.createProject({ name: "新项目 2", text: "有内容" });
  assert.equal(await store.discardEmptyProject(empty.id), true);
  assert.equal(existsSync(projectFile(empty.id)), false);
  assert.equal(await store.discardEmptyProject(used.id), false);
  assert.ok(existsSync(projectFile(used.id)));
});
