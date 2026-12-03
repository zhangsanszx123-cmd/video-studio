import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFinalProps, sfxCues, type FinalShot } from "./final-props";
import { defaultRender, emptyMeta, normalizeShot } from "./projects";
import { sfxNames, sfxWav } from "./sfx";

const shot = (id: number, from: number, transition: FinalShot["transition"], motion: FinalShot["motion"] = "push"): FinalShot => ({ id, from, transition, motion, src: "", shotType: "中景", duration: 60 });

test("rapid transitions are spaced out and simple cuts stay quiet", () => {
  const cues = sfxCues([
    shot(1, 0, "cut"), shot(2, 60, "whip"), shot(3, 120, "flash"),
    shot(4, 180, "cut", "impact"), shot(5, 210, "fade"), shot(6, 240, "glitch"),
  ], { src: n => `s:${n}` });
  assert.deepEqual(cues.map(c => [c.name, c.frame]), [["whoosh", 52], ["thud", 180]]);
  assert.equal(cues[0].src, "s:whoosh");
});

test("keywords leave space for transitions on either side and for other keywords", () => {
  const captions = [2, 6, 9, 10, 14, 18].map(start => ({
    start, end: start + 0.5,
    words: [{ text: "重点", start, end: start + 0.5, highlight: true, keywordStart: true }],
  }));
  const cues = sfxCues([shot(1, 0, "cut"), shot(2, 120, "flash")], { captions, src: n => n });
  assert.deepEqual(cues.map(cue => [cue.name, cue.frame]), [["shimmer", 120], ["pop", 270], ["pop2", 540]]);
});

test("the opening hit, end chime and a soft ducked pop frame the video", () => {
  const input = {
    ratio: "9:16" as const,
    shots: [normalizeShot({ narration: "开头关键词", keywords: ["开头", "关键词", "关键"] }, 0)],
    meta: { ...emptyMeta, hook: "开头" },
    render: defaultRender,
    words: ["开", "头", "关", "键", "词"].map((word, i) => ({ word, startTime: i === 0 ? 0.1 : i === 1 ? 0.3 : (i + 6) / 10, endTime: i === 0 ? 0.3 : i === 1 ? 0.5 : (i + 7) / 10 })),
    audioSeconds: 1.2,
    imageSrc: () => "",
    sfxSrc: () => "test.wav",
  };
  const { sfx, hook, endCardFrames } = buildFinalProps(input);
  assert.equal(hook, "开头");
  assert.ok(endCardFrames > 0);
  assert.deepEqual(sfx.map(cue => [cue.name, cue.frame, cue.gain]), [["hit", 0, 0.7], ["ding", 42, 0.48]]);
  const noHook = buildFinalProps({ ...input, render: { ...input.render, showHook: false } });
  assert.deepEqual(noHook.sfx.map(cue => [cue.name, cue.frame, cue.gain]), [["pop", 3, 0.245], ["ding", 42, 0.48]], "no hook, no opening hit; pop ducked under speech");
  const off = buildFinalProps({ ...input, render: { ...input.render, sfxOpening: false, sfxKeyword: false, sfxEnding: false } });
  assert.deepEqual(off.sfx, [], "category switches silence their cues");
  assert.deepEqual(buildFinalProps({ ...input, render: { ...input.render, sfx: false } }).sfx, []);
});

test("synthesised sfx are valid, non-silent, unclipped PCM WAV", () => {
  for (const name of sfxNames) {
    const wav = sfxWav(name);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 3000 && peak < 32767, `${name} peak ${peak}`);
    assert.deepEqual(sfxWav(name), wav, "deterministic");
  }
});

test("each transition kind has its own sound, impact moves thud, and ducking spares the voice-free gaps", () => {
  const names = (shots: FinalShot[], speech?: [number, number][]) => sfxCues(shots, { src: n => n, speech }).map(c => c.name);
  assert.deepEqual(names([shot(1, 0, "cut"), shot(2, 200, "flash")]), ["shimmer"]);
  assert.deepEqual(names([shot(1, 0, "cut"), shot(2, 200, "glitch")]), ["glitch"]);
  assert.deepEqual(names([shot(1, 0, "cut"), shot(2, 200, "zoom")]), ["whoosh"]);
  assert.deepEqual(names([shot(1, 0, "cut"), shot(2, 200, "fade", "impact")]), ["thud"]);
  assert.deepEqual(names([shot(1, 0, "cut"), shot(2, 200, "fade")]), []);
  const shots = [shot(1, 0, "cut"), shot(2, 300, "flash")];
  const [talking] = sfxCues(shots, { src: n => n, speech: [[9, 11]] }), [silent] = sfxCues(shots, { src: n => n, speech: [[1, 2]] });
  assert.ok(talking.gain! < silent.gain!);
});

test("transition effects can be switched off without touching keywords", () => {
  const captions = [{ start: 4, end: 4.5, words: [{ text: "重点", start: 4, end: 4.5, highlight: true, keywordStart: true }] }];
  const cues = sfxCues([shot(1, 0, "cut"), shot(2, 300, "flash")], { captions, src: n => n, groups: { transition: false } });
  assert.deepEqual(cues.map(c => c.name), ["pop"]);
});

test("keyword accents stay inside the shot, clear of transitions, spaced and capped", async () => {
  const { keywordAccents } = await import("./final-props");
  assert.deepEqual(keywordAccents([105, 120, 150, 200, 260, 300, 395], { from: 100, duration: 300 }), [20, 100, 160]);
  assert.deepEqual(keywordAccents([50, 98], { from: 0, duration: 100 }), [50], "beats in the last frames are skipped");
});

test("final props link each shot to the next transition and carry pace intensity", () => {
  const shots = [normalizeShot({ narration: "第一句。", keywords: [] }, 0), normalizeShot({ narration: "第二句重点。", keywords: ["重点"], transition: "whip" }, 1)];
  const words = ["第", "一", "句。", "第", "二", "句", "重", "点。"].map((word, i) => ({ word, startTime: i * 0.4, endTime: i * 0.4 + 0.35 }));
  const props = buildFinalProps({ ratio: "16:9", shots, meta: emptyMeta, render: defaultRender, words, audioSeconds: 3.3, imageSrc: () => "", pace: "标准" });
  assert.equal(props.shots[0].exit, "whip");
  assert.equal(props.shots[1].exit, undefined);
  assert.equal(props.intensity, 0.6);
  assert.ok(props.shots[1].accents!.length >= 0);
  assert.equal(buildFinalProps({ ratio: "16:9", shots, meta: emptyMeta, render: defaultRender, words, audioSeconds: 3.3, imageSrc: () => "" }).intensity, 1);
});
