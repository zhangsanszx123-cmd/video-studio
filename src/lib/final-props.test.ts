import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFinalProps, sfxCues, type FinalShot } from "./final-props";
import { defaultRender, emptyMeta, normalizeShot } from "./projects";
import { sfxWav } from "./sfx";

const shot = (id: number, from: number, transition: FinalShot["transition"], motion: FinalShot["motion"] = "push"): FinalShot => ({ id, from, transition, motion, src: "", shotType: "中景", duration: 60 });

test("rapid transitions are spaced out and simple cuts stay quiet", () => {
  const cues = sfxCues([
    shot(1, 0, "cut"), shot(2, 60, "whip"), shot(3, 120, "flash"),
    shot(4, 180, "cut", "impact"), shot(5, 210, "fade"), shot(6, 240, "glitch"),
  ], { src: n => `s:${n}` });
  assert.deepEqual(cues.map(c => [c.name, c.frame]), [["whoosh", 52], ["hit", 240]]);
  assert.equal(cues[0].src, "s:whoosh");
});

test("keywords leave space for transitions on either side and for other keywords", () => {
  const captions = [2, 6, 9, 10, 14, 18].map(start => ({
    start, end: start + 0.5,
    words: [{ text: "重点", start, end: start + 0.5, highlight: true, keywordStart: true }],
  }));
  const cues = sfxCues([shot(1, 0, "cut"), shot(2, 120, "flash")], { captions, src: n => n });
  assert.deepEqual(cues.map(cue => [cue.name, cue.frame]), [["hit", 120], ["pop", 270], ["pop", 540]]);
});

test("the opening and end card stay quiet, with one soft pop for nearby keywords", () => {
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
  assert.deepEqual(sfx.map(cue => [cue.name, cue.frame, cue.gain]), [["hit", 0, 0.7]]);
  const noHook = buildFinalProps({ ...input, render: { ...input.render, showHook: false } });
  assert.deepEqual(noHook.sfx.map(cue => [cue.name, cue.frame, cue.gain]), [["pop", 3, 0.35]], "no hook, no opening hit");
  assert.deepEqual(buildFinalProps({ ...input, render: { ...input.render, sfx: false } }).sfx, []);
});

test("synthesised sfx are valid, non-silent, unclipped PCM WAV", () => {
  for (const name of ["whoosh", "hit", "pop"] as const) {
    const wav = sfxWav(name);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 3000 && peak < 32767, `${name} peak ${peak}`);
    assert.deepEqual(sfxWav(name), wav, "deterministic");
  }
});
