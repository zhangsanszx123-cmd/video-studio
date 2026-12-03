import { test } from "node:test";
import assert from "node:assert/strict";
import { fallbackKeywords, parseModelJson, plainText, repairNarration, storyboardMessages, targetShotCount, validateStoryboard } from "./storyboard";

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

test("repairNarration re-cuts the source at the model's boundaries", () => {
  const damaged = { shots: [shot("道家识人术就一条：反过来看。"), shot("不看相，不问卦，看他多什么。"), shot("一个人拼命往外显摆的，恰恰是他最缺的东西。")] };
  assert.notDeepEqual(validateStoryboard(damaged, source).problems, []);
  const fixed = validateStoryboard(repairNarration(damaged, source), source);
  assert.deepEqual(fixed.problems, []);
  assert.equal(fixed.result!.shots.length, 3);
  assert.equal(plainText(fixed.result!.shots.map(s => s.narration).join("")), plainText(source));
  assert.match(fixed.result!.shots[0].narration, /反过来看。$/, "cut snaps to the sentence end");
});

test("repairNarration gives up when the model output is nowhere near the source", () => {
  const far = { shots: [shot("完全无关的一句话")] };
  assert.equal(repairNarration(far, source), far);
});

test("fallbackKeywords prefers numbers, then emphasis words", () => {
  assert.deepEqual(fallbackKeywords("他三年赚了500万"), ["三年"]);
  assert.deepEqual(fallbackKeywords("只用了50%的力气"), ["50%"]);
  assert.deepEqual(fallbackKeywords("千万别相信这句话"), ["千万别"]);
  assert.deepEqual(fallbackKeywords("今天天气很好"), []);
  assert.deepEqual(fallbackKeywords("一个人拼命往外显摆的"), [], "everyday 一个 is not a keyword");
  assert.deepEqual(fallbackKeywords("其实没有人在意"), ["没有人"], "contrast words beat weak emphasis");
  assert.deepEqual(fallbackKeywords("往往最在乎钱"), ["最在乎钱"]);
  assert.deepEqual(fallbackKeywords("恰恰是他最缺的"), ["恰恰"]);
  assert.deepEqual(fallbackKeywords("花了两年和一百块"), ["两年"]);
  const { result } = validateStoryboard({ shots: [shot(source, { keywords: [] })] }, source);
  assert.ok(result!.shots[0].keywords.length <= 1);
});

test("prompt carries platform, genre and target count", () => {
  const { messages, targetShots } = storyboardMessages({ text: source, style: "水墨", ratio: "9:16", pace: "紧凑", density: "细致", platform: "小红书", genre: "情感" });
  assert.equal(targetShots, 2);
  assert.match(messages[0].content, /小红书/);
  assert.match(messages[0].content, /戳心钩子/);
  assert.match(messages[1].content, /水墨/);
});

test("repairNarration keeps a dropped sentence with its own shot so later image prompts stay aligned", () => {
  const src = "第一句话讲开头。第二句话讲原因很重要。第三句话讲方法步骤。第四句话讲结果。第五句话引导关注。";
  const model = { shots: ["第一句话讲开头。", "第三句话讲方法步骤。", "第四句话讲结果。", "第五句话引导关注。"].map((n, i) => shot(n, { imagePrompt: "abcd"[i] })) };
  const out = repairNarration(model, src) as { shots: { narration: string; imagePrompt: string }[]; repairedShots: number[] };
  assert.deepEqual(out.shots.map(s => [s.imagePrompt, s.narration]), [
    ["a", "第一句话讲开头。第二句话讲原因很重要。"], ["b", "第三句话讲方法步骤。"], ["c", "第四句话讲结果。"], ["d", "第五句话引导关注。"],
  ]);
  assert.deepEqual(out.repairedShots, [1]);
  assert.deepEqual(validateStoryboard(out, src).problems, []);
});

test("repairNarration absorbs duplicated text and reports the touched shot", () => {
  const src = "第一句话讲开头。第二句话讲原因很重要。第三句话讲方法步骤。";
  const model = { shots: [shot("第一句话讲开头。第二句话讲原因很重要。"), shot("第二句话讲原因很重要。第三句话讲方法步骤。")] };
  const out = repairNarration(model, src) as { shots: { narration: string }[]; repairedShots: number[] };
  assert.equal(plainText(out.shots.map(s => s.narration).join("")), plainText(src));
  assert.ok(out.repairedShots.length >= 1);
});

test("style brief keeps photographic lighting away from ink, line and pixel styles", async () => {
  const { styleBrief, allVisualStyles } = await import("./visual-styles");
  for (const name of ["水墨风", "简笔线条画", "扁平线条", "像素风", "老照片", "治愈日漫"]) {
    const brief = styleBrief(name);
    assert.doesNotMatch(brief.lighting, /电影级/, name);
    assert.ok(brief.avoid, `${name} has exclusions`);
  }
  assert.match(styleBrief("写实电影").avoid, /插画感/);
  assert.match(styleBrief("三渲二现代").avoid, /真人照片质感/);
  assert.match(styleBrief("游戏CG").lighting, /体积光/);
  assert.ok(allVisualStyles.every(s => s.avoid && s.description.length > 40), "every style has a rich description and exclusions");
  assert.ok(allVisualStyles.every(s => styleBrief(s.name).lighting), "every style gets lighting guidance");
  assert.equal(styleBrief("自定义的奇怪画风").description, "自定义的奇怪画风");
  const { messages } = storyboardMessages({ text: source, style: styleBrief("水墨风"), ratio: "9:16", pace: "紧凑", density: "精简", platform: "抖音", genre: "知识" });
  assert.match(messages[1].content, /避免：.*鲜艳饱和色/);
  assert.match(messages[1].content, /以画风为准/);
  assert.doesNotMatch(messages[0].content, /高饱和/);
});

test("storyboard prompt covers beats, visual metaphors, image-prompt structure and packaging rules", () => {
  const { messages } = storyboardMessages({ text: source, style: "水墨", ratio: "16:9", pace: "标准", density: "精简", platform: "抖音", genre: "知识" });
  const system = messages[0].content;
  for (const rule of [/beat/, /视觉隐喻/, /至少变化两项/, /60–150字/, /横屏16:9/, /舒缓/, /不要复述画风说明/, /flash与glitch合计不超过3次/, /不要和hook完全相同/]) assert.match(system, rule);
  assert.doesNotMatch(messages[1].content, /必须明确使用这一画风/, "style message no longer asks prompts to restate the style");
});
