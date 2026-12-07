import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFinalProps, emphasisCues, emphasisLines } from "./final-props";
import { defaultConfig, defaultRender, emptyMeta, normalizeRender, normalizeShot } from "./projects";
import { storyboardMessages } from "./storyboard";
import { applyStyle, packOf, renderDefaults } from "./style-packs";
import { styleBrief } from "./visual-styles";
import { slotOf } from "./sfx";

const shots = [
  normalizeShot({ narration: "第一句很平常。", keywords: ["平常"], transition: "flash", motion: "impact" }, 0),
  normalizeShot({ narration: "第二句是重点金句。", keywords: ["重点"], transition: "whip", motion: "orbit", emphasis: "重点金句" }, 1),
  normalizeShot({ narration: "第三句收尾。", keywords: [], transition: "glitch", emphasis: "第三句收尾" }, 2),
];
const text = shots.map(s => s.narration).join("");
const words = Array.from(text).filter(c => !/[。]/.test(c)).map((word, i) => ({ word, startTime: i * 0.5, endTime: i * 0.5 + 0.45 }));
const input = { ratio: "16:9" as const, shots, meta: { ...emptyMeta, hook: "开场", title: "标题" }, render: defaultRender, words, audioSeconds: words.length * 0.5, imageSrc: () => "" };

test("the two narration styles carry packs; every other style keeps the viral packaging", () => {
  assert.equal(packOf("扁平美漫解说"), "comic");
  assert.equal(packOf("温情漫画解说"), "warm");
  assert.equal(packOf("复古美漫"), undefined);
  assert.equal(packOf(undefined), undefined);
  assert.ok(styleBrief("扁平美漫解说").description.includes("品红"));
});

test("regular styles build exactly the same props as before", () => {
  const props = buildFinalProps({ ...input, style: "复古美漫" });
  assert.deepEqual(props, buildFinalProps(input));
  assert.equal(props.pack, undefined);
  assert.equal(props.watermark, undefined);
  assert.equal(props.emphases, undefined);
  assert.deepEqual(props.shots.map(s => s.transition), ["cut", "whip", "glitch"], "the first shot always cuts in");
});

test("comic: hard cuts, gentle moves, no punch-ins, no key sentences", () => {
  const props = buildFinalProps({ ...input, style: "扁平美漫解说", render: { ...defaultRender, ...renderDefaults("comic") } });
  assert.equal(props.pack, "comic");
  assert.deepEqual(props.shots.map(s => s.transition), ["cut", "cut", "cut"]);
  assert.deepEqual(props.shots.map(s => s.motion), ["push", "push", "push"]);
  assert.ok(props.shots.every(s => !s.accents?.length));
  assert.deepEqual(props.emphases, []);
  assert.equal(props.watermark, "仅代表个人观点，无任何不良导向");
  assert.equal(props.endCardFrames, 0);
  assert.equal(props.showProgress, false);
});

test("warm: dissolves and key sentences timed to their words", () => {
  const props = buildFinalProps({ ...input, style: "温情漫画解说", render: { ...defaultRender, ...renderDefaults("warm") } });
  assert.deepEqual(props.shots.map(s => s.transition), ["cut", "fade", "fade"]);
  assert.equal(props.transitionFrames, 15);
  // "重点金句" follows the 10 plain characters of "第一句很平常" + "第二句是"; "第三句收尾" follows 14.
  const [first, second] = props.emphases!;
  assert.equal(first.start, 10 * 0.5);
  assert.deepEqual(first.lines, ["重点金句"]);
  assert.equal(second.start, 14 * 0.5);
  assert.ok(Math.abs(first.end - (second.start - 0.1)) < 1e-9, "the earlier sentence makes way for the next");
  assert.equal(second.look, 1);
});

test("key sentences never cover the hook and overlapping ones are dropped", () => {
  const cues = emphasisCues([{ narration: "开头就是金句。", emphasis: "开头就是金句" }], words, 1.8);
  assert.equal(cues[0].start, 1.8);
  assert.deepEqual(emphasisCues([{ narration: "短。", emphasis: "短" }], [{ word: "短", startTime: 0, endTime: 0.4 }], 1.8), []);
  assert.deepEqual(emphasisLines("几千年风俗规矩刻在骨子里，哪能说丢就丢。"), ["几千年风俗规矩刻在骨子里", "哪能说丢就丢"]);
  // Without punctuation the line breaks at a word boundary: "父母" must stay together.
  assert.deepEqual(emphasisLines("这年头还敢催婚的父母堪比敢死队的勇士").every(l => !/父$/.test(l)), true);
});

test("warm title arrivals have one synced sound even with caption keyword ticks off, and obey mute", () => {
  const render = { ...defaultRender, ...renderDefaults("warm"), sfx: true };
  const props = buildFinalProps({ ...input, style: "温情漫画解说", render, sfxSrc: name => `/sfx/${name}.wav` });
  for (const cue of props.emphases!) {
    const frame = Math.ceil(cue.start * 30);
    const sounds = props.sfx.filter(s => Math.abs(s.frame - frame) < 7.5);
    assert.equal(sounds.length, 1);
    assert.equal(sounds[0].frame, frame);
    assert.equal(sounds[0].name, "pop");
  }
  assert.deepEqual(buildFinalProps({ ...input, style: "温情漫画解说", render: { ...render, sfx: false }, sfxSrc: name => name }).sfx, []);
  const comic = buildFinalProps({ ...input, style: "扁平美漫解说", render: { ...defaultRender, ...renderDefaults("comic"), sfx: true }, sfxSrc: name => name });
  assert.ok(comic.sfx.every(s => s.name !== "pop"));
});

test("legacy keyword-sound settings no longer add ticks, while warm title sounds remain", () => {
  for (const style of ["温情漫画解说", "扁平美漫解说", "复古美漫"]) {
    const render = { ...defaultRender, sfx: true, sfxKeyword: true };
    const withLegacyFlag = buildFinalProps({ ...input, style, render, sfxSrc: name => name });
    const disabled = buildFinalProps({ ...input, style, render: { ...render, sfxKeyword: false }, sfxSrc: name => name });
    assert.deepEqual(withLegacyFlag.sfx, disabled.sfx);
    if (style === "温情漫画解说") assert.ok(withLegacyFlag.sfx.some(s => s.name === "pop"));
    else assert.ok(withLegacyFlag.sfx.every(s => !s.name.startsWith("pop")));
  }
});

test("all styles share the same built-in opening sound and opening upload slot", () => {
  const render = { ...defaultRender, sfx: true, showHook: true, sfxOpening: true };
  const warm = buildFinalProps({ ...input, style: "温情漫画解说", render, sfxSrc: name => name });
  const opening = warm.sfx.find(s => s.frame === 0)!;
  assert.equal(opening.name, "hit");
  assert.equal(opening.src, "hit");
  assert.equal(slotOf(opening.name), "hit");
  const comic = buildFinalProps({ ...input, style: "扁平美漫解说", render, sfxSrc: name => name });
  assert.equal(comic.sfx.find(s => s.frame === 0)?.name, "hit");
  assert.deepEqual(comic.sfx.find(s => s.frame === 0), opening);
  const off = buildFinalProps({ ...input, style: "温情漫画解说", render: { ...render, sfxOpening: false }, sfxSrc: name => name });
  assert.ok(off.sfx.every(s => s.name !== "hit"));
});

test("both narration packs give ordinary picture changes sound when enabled, and obey the transition switch", () => {
  for (const style of ["温情漫画解说", "扁平美漫解说"]) {
    const render = { ...defaultRender, sfx: true, sfxTransition: true, sfxOpening: false, showHook: false, showEndCard: false };
    const props = buildFinalProps({ ...input, style, shots: shots.map(s => ({ ...s, emphasis: undefined })), render, sfxSrc: name => name });
    const cues = props.sfx.filter(s => s.name === "whoosh");
    assert.ok(cues.length > 0, style);
    for (const cue of cues) {
      assert.ok(props.shots.slice(1).some(s => s.from === cue.frame), "sound starts at the picture change");
      assert.ok(cue.gain! > 0 && cue.gain! < 1, "restrained volume under narration");
    }
    const off = buildFinalProps({ ...input, style, shots: shots.map(s => ({ ...s, emphasis: undefined })), render: { ...render, sfxTransition: false }, sfxSrc: name => name });
    assert.deepEqual(off.sfx, []);
    const muted = buildFinalProps({ ...input, style, render: { ...render, sfx: false }, sfxSrc: name => name });
    assert.deepEqual(muted.sfx, []);
  }
});

test("emphasis and watermark are sanitised", () => {
  assert.equal(normalizeShot({ narration: "原文一句话。", emphasis: "改写的话" }, 0).emphasis, undefined);
  assert.equal(normalizeShot({ narration: "原文一句话。", emphasis: "“一句话。”" }, 0).emphasis, "一句话");
  assert.equal(normalizeShot({ narration: "原文。" }, 0).emphasis, undefined);
  assert.equal(normalizeRender({ watermark: "x".repeat(50) }).watermark!.length, 30);
  assert.equal(normalizeRender({ watermark: 5 }).watermark, "");
});

test("only the warm style asks the model for key sentences", () => {
  const base = { text: "一句话。", ratio: "16:9", pace: "紧凑", density: "精简" as const, platform: "抖音" as const, genre: "知识" as const };
  assert.ok(storyboardMessages({ ...base, style: styleBrief("温情漫画解说"), emphasis: true }).messages[0].content.includes("emphasis"));
  assert.ok(!storyboardMessages({ ...base, style: styleBrief("复古美漫") }).messages[0].content.includes("emphasis"));
});

test("switching into and out of a packaged style swaps packaging but keeps music", () => {
  const project = { config: { ...defaultConfig, style: "复古美漫" }, render: { ...defaultRender, bgmId: "123e4567-e89b-42d3-a456-426614174000", bgmVolume: 0.2 } };
  const warm = applyStyle(project, "温情漫画解说");
  assert.equal(warm.config.style, "温情漫画解说");
  assert.equal(warm.config.shotDensity, "标准");
  assert.equal(warm.render.captionStyle, "soft");
  assert.equal(warm.render.showEndCard, false);
  assert.equal(warm.render.bgmId, project.render.bgmId);
  assert.equal(warm.render.bgmVolume, 0.2);
  const back = applyStyle(warm, "写实电影");
  assert.deepEqual(back.render, project.render);
  assert.equal(back.config.shotDensity, defaultConfig.shotDensity);
  const plain = applyStyle(project, "写实电影");
  assert.equal(plain.render, project.render, "regular → regular leaves render untouched");
});
