import { test } from "node:test";
import assert from "node:assert/strict";
import { parseModelJson, plainText, storyboardMessages, targetShotCount, validateStoryboard } from "./storyboard";

const source = "道家识人术就一条：反过来看。不看相，不问卦，就看一样，看他多什么。一个人拼命往外显摆的，恰恰是他最缺的。";
const shot = (narration: string, extra: Record<string, unknown> = {}) => ({ narration, imagePrompt: "画面", shotType: "特写", motion: "push", transition: "flash", keywords: [], ...extra });

test("plainText ignores punctuation and whitespace", () => {
  assert.equal(plainText("你好，世界！ A-1"), "你好世界A1");
});

test("targetShotCount follows density and clamps", () => {
  assert.equal(targetShotCount("短", "精简"), 1);
  assert.equal(targetShotCount("字".repeat(120), "精简"), 2);
  assert.equal(targetShotCount("字".repeat(120), "细致"), 6);
  assert.equal(targetShotCount("字".repeat(5000), "细致"), 24);
});

test("parseModelJson tolerates fences and surrounding prose", () => {
  assert.deepEqual(parseModelJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseModelJson('好的：{"a":{"b":2}} 完成'), { a: { b: 2 } });
  assert.throws(() => parseModelJson("没有JSON"));
});

test("valid storyboard passes and is normalized", () => {
  const { result, problems } = validateStoryboard({ title: "识人术", hook: "反过来看", shots: [
    shot("道家识人术就一条：反过来看。", { keywords: ["反过来看", "不存在的词"], transition: "flash" }),
    shot("不看相，不问卦，就看一样，看他多什么。", { shotType: "特写", motion: "bogus", camera: "镜头拉远" }),
    shot("一个人拼命往外显摆的，恰恰是他最缺的。", { shotType: "全景", transition: "nope" }),
  ] }, source);
  assert.deepEqual(problems, []);
  const shots = result!.shots;
  assert.deepEqual(shots.map(s => s.id), [1, 2, 3]);
  assert.equal(shots[0].transition, "cut", "first shot always cuts in");
  assert.deepEqual(shots[0].keywords, ["反过来看"], "keywords must appear in narration");
  assert.notEqual(shots[1].shotType, shots[0].shotType, "adjacent shot types differ");
  assert.equal(shots[1].motion, "pull", "invalid motion falls back to camera guess");
  assert.equal(shots[2].transition, "cut");
  assert.equal(result!.meta.hook, "反过来看");
});

test("missing, duplicated and rewritten narration are reported", () => {
  assert.match(validateStoryboard({ shots: [shot("道家识人术就一条：反过来看。")] }, source).problems.join(), /遗漏/);
  assert.match(validateStoryboard({ shots: [shot(source), shot("反过来看")] }, source).problems.join(), /重复/);
  assert.match(validateStoryboard({ shots: [shot(source.replace("识人", "看人"))] }, source).problems.join(), /改写/);
  assert.match(validateStoryboard({}, source).problems.join(), /没有返回/);
});

test("punctuation differences are tolerated", () => {
  assert.deepEqual(validateStoryboard({ shots: [shot(source.replace(/[，。：]/g, " "))] }, source).problems, []);
});

test("prompt carries platform, genre and target count", () => {
  const { messages, targetShots } = storyboardMessages({ text: source, style: "水墨", ratio: "9:16", pace: "紧凑", density: "细致", platform: "小红书", genre: "情感" });
  assert.equal(targetShots, 2);
  assert.match(messages[0].content, /小红书/);
  assert.match(messages[0].content, /戳心钩子/);
  assert.match(messages[1].content, /水墨/);
});
