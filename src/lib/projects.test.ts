import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultConfig, defaultRender, isEmptyProject, normalizeConfig, normalizeProject, normalizeRender, type Project } from "./projects";

test("only untouched projects count as empty", () => {
  const blank = { name: "新项目 8", text: "  ", shots: [] as Project["shots"] };
  assert.equal(isEmptyProject(blank), true);
  assert.equal(isEmptyProject({ ...blank, name: "未命名项目" }), true);
  assert.equal(isEmptyProject({ ...blank, name: "我的视频" }), false, "renamed");
  assert.equal(isEmptyProject({ ...blank, text: "文案" }), false, "has script");
  assert.equal(isEmptyProject({ ...blank, speechId: "x" }), false, "has media");
});

test("legacy project gains new fields with sensible defaults", () => {
  const legacy = { id: "x", name: "旧", text: "t", config: { ratio: "9:16", pace: "紧凑", style: "写实电影" }, tasks: { 1: "task_1" }, step: 2, createdAt: 1, updatedAt: 1,
    shots: [{ id: 1, narration: "第一句。", imagePrompt: "p", camera: "缓慢拉远", transition: "闪白切换" }] } as unknown as Project;
  const p = normalizeProject(legacy);
  assert.equal(p.config.platform, "抖音");
  assert.equal(p.config.genre, "知识");
  assert.deepEqual(p.render, normalizeRender(defaultRender));
  assert.deepEqual(p.meta, { title: "", hook: "", coverText: "", visualBible: "" });
  assert.equal(p.shots[0].motion, "pull");
  assert.equal(p.shots[0].transition, "flash");
  assert.equal(p.shots[0].shotType, "中景");
  assert.deepEqual(p.shots[0].keywords, []);
  assert.deepEqual(p.tasks, { 1: "task_1" });
});

test("render settings reject out-of-range values", () => {
  const r = normalizeRender({ captionStyle: "neon", captionSize: 500, captionPosition: 10, bgmVolume: 3, showHook: "yes", bgmId: "../etc" });
  assert.equal(r.captionStyle, "douyin");
  assert.equal(r.captionSize, defaultRender.captionSize);
  assert.equal(r.captionPosition, defaultRender.captionPosition);
  assert.equal(r.bgmVolume, defaultRender.bgmVolume);
  assert.equal(r.showHook, true);
  assert.equal(r.bgmId, undefined);
});

test("normalizeRender keeps only valid custom sfx slots and defaults new switches", () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  const r = normalizeRender({ sfxCustom: { whoosh: id, hit: "../etc/passwd", bogus: id, pop: 5 }, sfxKeyword: "no" });
  assert.deepEqual(r.sfxCustom, { whoosh: id });
  assert.equal(r.sfxKeyword, true);
  assert.equal(r.sfxEnding, true);
  assert.equal(normalizeRender({ sfxCustom: { hit: "bad" } }).sfxCustom, undefined);
  assert.equal(normalizeRender({}).sfxCustom, undefined);
});

test("normalizeConfig fills and clamps speech speed", () => {
  assert.equal(normalizeProject({ config: {} } as Project).config.speechSpeed, 1);
  assert.equal(normalizeProject({ config: { speechSpeed: 9 } } as unknown as Project).config.speechSpeed, 1.5);
});

test("new projects default to landscape, 扁平美漫解说 and 1.3x speech; legacy values are kept", () => {
  assert.equal(defaultConfig.ratio, "16:9");
  assert.equal(defaultConfig.style, "扁平美漫解说");
  assert.equal(normalizeConfig({ style: "复古美漫" }).style, "复古美漫");
  assert.equal(defaultConfig.speechSpeed, 1.3);
  assert.equal(normalizeConfig(defaultConfig).speechSpeed, 1.3);
  assert.equal(normalizeConfig({ ratio: "9:16", style: "写实电影" }).speechSpeed, 1, "projects saved before speed existed stay at 1.0x");
  assert.equal(normalizeConfig({ speechSpeed: 1.15 }).speechSpeed, 1.15);
});
