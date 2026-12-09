import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { defaultBgm } from "./bgm-preset";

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

test("new projects apply the default comic packaging while explicit styles and render overrides are respected", async () => {
  const project = await store.createProject({ name: "默认模板" });
  assert.equal(project.config.style, "扁平美漫解说");
  assert.equal(project.config.speechSpeed, 1.1);
  assert.equal(project.render.captionStyle, "comic");
  assert.equal(project.render.captionFont, "smiley");
  assert.equal(project.render.captionSize, 81);
  assert.equal(project.render.captionPosition, 82);
  assert.equal(project.render.bgmId, defaultBgm.id);
  assert.equal(project.render.bgmVolume, .68);
  assert.equal(project.render.narrationVolume, 1.4);
  assert.equal(project.render.sfxEnabled?.whoosh, false);
  assert.equal(project.render.sfxEnabled?.thud, true);
  assert.equal(project.render.showEndCard, false);
  assert.equal(project.render.showProgress, false);
  const saved = await store.getProject(project.id);
  assert.deepEqual(saved.render, project.render);
  const regular = await store.createProject({ config: { style: "复古美漫" } });
  assert.equal(regular.config.style, "复古美漫");
  assert.equal(regular.render.captionStyle, "douyin");
  const custom = await store.createProject({ config: { speechSpeed: 1.25 }, render: { narrationVolume: .5, captionSize: 66, sfxEnabled: { whoosh: true } } });
  assert.equal(custom.config.speechSpeed, 1.25);
  assert.equal(custom.render.captionStyle, "comic");
  assert.equal(custom.render.captionSize, 66);
  assert.equal(custom.render.narrationVolume, .5);
  assert.equal(custom.render.sfxEnabled?.whoosh, true);
  const mutedMusic = JSON.parse(JSON.stringify({ ...project.render, bgmId: undefined }));
  await store.updateProject(project.id, { render: mutedMusic });
  assert.equal((await store.getProject(project.id)).render.bgmId, undefined);
  const { findBgm } = await import("./bgm");
  const bundled = await findBgm(defaultBgm.id);
  assert.equal(bundled.type, "audio/mpeg");
  assert.ok(existsSync(bundled.file));
});

test("discardEmptyProject only drops untouched projects", async () => {
  const empty = await store.createProject({ name: "新项目 1" });
  const used = await store.createProject({ name: "新项目 2", text: "有内容" });
  assert.equal(await store.discardEmptyProject(empty.id), true);
  assert.equal(existsSync(projectFile(empty.id)), false);
  assert.equal(await store.discardEmptyProject(used.id), false);
  assert.ok(existsSync(projectFile(used.id)));
});

test("automatic projects use new project defaults and can hand off to the manual workbench", async () => {
  const manual = await store.createProject({});
  const automatic = await store.createProject({ generationMode: "automatic", config: { ratio: "9:16" }, render: { captionSize: 40 } });
  const saved = await store.getProject(automatic.id);
  assert.equal(saved.generationMode, "automatic");
  assert.deepEqual(saved.config, manual.config);
  assert.deepEqual(saved.render, manual.render);
  const switched = await store.updateProject(saved.id, { generationMode: null, step: 4 });
  assert.equal(switched.generationMode, undefined);
  assert.equal(switched.step, 4);
  assert.deepEqual(switched.render, manual.render);
});

test("editing narration keeps publish copy, and covers/step 4 are validated", async () => {
  const p = await store.createProject({ name: "发布", text: "甲乙", shots: [{ id: 1, narration: "甲乙", imagePrompt: "x" }] });
  const withCopy = await store.updateProject(p.id, { publish: { titles: ["标题"], description: "", hashtags: [], basis: "abc" } });
  const edited = await store.updateProject(p.id, { shots: [{ id: 1, narration: "甲丙", imagePrompt: "x" }], publish: withCopy.publish });
  assert.deepEqual(edited.publish?.titles, ["标题"], "copy survives narration edits; the UI flags it as outdated instead");
  const covered = await store.updateProject(p.id, { step: 4, covers: { shotId: 1, jobId: "../../etc" } });
  assert.equal(covered.step, 4);
  assert.deepEqual(covered.covers, { shotId: 1 });
});
