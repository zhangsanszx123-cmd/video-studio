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

test("discardEmptyProject only drops untouched projects", async () => {
  const empty = await store.createProject({ name: "新项目 1" });
  const used = await store.createProject({ name: "新项目 2", text: "有内容" });
  assert.equal(await store.discardEmptyProject(empty.id), true);
  assert.equal(existsSync(projectFile(empty.id)), false);
  assert.equal(await store.discardEmptyProject(used.id), false);
  assert.ok(existsSync(projectFile(used.id)));
});
