import { test } from "node:test";
import assert from "node:assert/strict";
import { alignShots, kineticCaptions, wordsFromCaptions } from "./timeline";
import type { TimedWord } from "./subtitles";

/** One word per character, 0.2s each, with a 0.5s pause after sentence-ending punctuation. */
function speak(text: string): TimedWord[] {
  const words: TimedWord[] = []; let t = 0;
  for (const ch of Array.from(text)) {
    if (/[。！？，]/.test(ch)) { if (words.length) words[words.length - 1].word += ch; t += /[。！？]/.test(ch) ? 0.5 : 0.15; continue; }
    words.push({ word: ch, startTime: t, endTime: t + 0.2 }); t += 0.2;
  }
  return words;
}

test("shots align to the sentence where their narration starts", () => {
  const shots = [{ id: 1, narration: "反过来看。" }, { id: 2, narration: "看他多什么。" }, { id: 3, narration: "恰恰最缺。" }];
  const words = speak(shots.map(s => s.narration).join(""));
  const t = alignShots(shots, words, 6);
  assert.equal(t[0].start, 0);
  // Shot 2 starts at "看" (index 4): 4*0.2 + 0.5 pause = 1.3s; cut lands just before it, after the previous word ended (0.8).
  assert.ok(t[1].start > 0.8 && t[1].start <= 1.3, `got ${t[1].start}`);
  assert.equal(t[0].end, t[1].start);
  assert.equal(t[1].end, t[2].start);
  assert.equal(t[2].end, 6, "last shot extends to audio end");
});

test("repeated characters do not confuse alignment", () => {
  const shots = [{ id: 1, narration: "看看看。" }, { id: 2, narration: "看看。" }];
  const t = alignShots(shots, speak("看看看。看看。"), 3);
  assert.ok(Math.abs(t[1].start - (0.6 + 0.5 - 0.12)) < 1e-9, `got ${t[1].start}`);
});

test("TTS text normalisation is handled proportionally", () => {
  const shots = [{ id: 1, narration: "第1名。" }, { id: 2, narration: "第二名。" }];
  // TTS reads "1" as "一"; same length so mapping is exact.
  const t = alignShots(shots, speak("第一名。第二名。"), 3);
  assert.ok(t[1].start > 0.6 && t[1].start <= 1.1);
});

test("empty shots and missing words fall back safely", () => {
  assert.deepEqual(alignShots([], [], 5), []);
  const even = alignShots([{ id: 1, narration: "甲" }, { id: 2, narration: "乙" }], [], 4);
  assert.deepEqual(even.map(s => [s.start, s.end]), [[0, 2], [2, 4]]);
  const withEmpty = alignShots([{ id: 1, narration: "甲乙" }, { id: 2, narration: "" }, { id: 3, narration: "丙" }], speak("甲乙丙"), 1);
  assert.ok(withEmpty.every((s, i) => i === 0 || s.start >= withEmpty[i - 1].start + 0.3 - 1e-9), "every shot gets a minimum duration");
});

test("kinetic captions break on punctuation, hide it and highlight keywords", () => {
  const cues = kineticCaptions(speak("道家识人术就一条，反过来看。看他多什么。"), ["反过来看", "多什么"], 14);
  assert.deepEqual(cues.map(c => c.words.map(w => w.text).join("")), ["道家识人术就一条", "反过来看", "看他多什么"]);
  assert.deepEqual(cues[1].words.map(w => w.highlight), [true, true, true, true]);
  assert.deepEqual(cues[2].words.map(w => w.highlight), [false, false, true, true, true]);
  assert.ok(cues[0].end <= cues[1].start + 1e-9, "cues do not overlap");
});

test("long runs split at maxChars", () => {
  const cues = kineticCaptions(speak("一二三四五六七八九十甲乙丙丁"), [], 6);
  assert.ok(cues.every(c => c.words.length <= 6));
  assert.equal(cues.map(c => c.words.map(w => w.text).join("")).join(""), "一二三四五六七八九十甲乙丙丁");
});

test("wordsFromCaptions spreads cue time across characters", () => {
  const words = wordsFromCaptions([{ text: "甲乙", start: 1, end: 2 }]);
  assert.deepEqual(words, [{ word: "甲", startTime: 1, endTime: 1.5 }, { word: "乙", startTime: 1.5, endTime: 2 }]);
});
