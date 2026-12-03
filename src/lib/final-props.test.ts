import { test } from "node:test";
import assert from "node:assert/strict";
import { sfxCues, type FinalShot } from "./final-props";
import { sfxWav } from "./sfx";

const shot = (id: number, from: number, transition: FinalShot["transition"], motion: FinalShot["motion"] = "push"): FinalShot => ({ id, from, transition, motion, src: "", shotType: "中景", duration: 60 });

test("sfx cues follow transitions, hook and end card", () => {
  const cues = sfxCues([shot(1, 0, "cut"), shot(2, 60, "whip"), shot(3, 120, "flash"), shot(4, 180, "cut", "impact"), shot(5, 240, "fade")], { hook: true, endCardFrom: 300, src: n => `s:${n}` });
  assert.deepEqual(cues.map(c => [c.name, c.frame]), [["hit", 0], ["whoosh", 52], ["hit", 120], ["hit", 180], ["pop", 304]]);
  assert.equal(cues[1].src, "s:whoosh");
});

test("no hook and no end card means no extra cues; negative frames dropped", () => {
  assert.deepEqual(sfxCues([shot(1, 0, "cut"), shot(2, 4, "zoom")], { hook: false, src: n => n }), []);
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
