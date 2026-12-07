import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSfxEnabled, sfxSlots, type SfxSlot } from "./sfx";
import { defaultConfig, defaultRender, emptyMeta, normalizeRender, normalizeShot } from "./projects";
import { applyStyle } from "./style-packs";
import { buildFinalProps, sfxCues, type FinalShot } from "./final-props";

test("legacy categories migrate to individual switches, ignoring the retired keyword tick flag", () => {
  const settings = normalizeRender({ sfxTransition: false, sfxOpening: false, sfxEnding: false, sfxKeyword: false });
  assert.deepEqual(settings.sfxEnabled, { whoosh: false, thud: false, glitch: false, shimmer: false, hit: false, pop: true, ding: false });
  const explicit = normalizeRender({ ...settings, sfxEnabled: { whoosh: true, pop: false } });
  assert.equal(explicit.sfxEnabled?.whoosh, true);
  assert.equal(explicit.sfxEnabled?.thud, false);
  assert.equal(explicit.sfxEnabled?.pop, false);
  assert.deepEqual(normalizeRender(JSON.parse(JSON.stringify(explicit))).sfxEnabled, explicit.sfxEnabled);
  const invalid = normalizeRender({ sfxEnabled: { hit: "false", pop: false, unknown: true } });
  assert.deepEqual(Object.keys(invalid.sfxEnabled!).sort(), [...sfxSlots].sort());
  assert.equal(invalid.sfxEnabled?.hit, true);
});

test("switching visual styles keeps all sound switches and uploaded replacements", () => {
  const enabled = { ...resolveSfxEnabled({}), pop: false, shimmer: false };
  const project = { config: defaultConfig, render: { ...defaultRender, sfxEnabled: enabled, sfxVolume: .4, sfxCustom: { hit: "123e4567-e89b-42d3-a456-426614174000" } } };
  for (const style of ["温情漫画解说", "扁平美漫解说", "复古美漫"]) {
    const next = applyStyle(project, style);
    assert.deepEqual(next.render.sfxEnabled, enabled);
    assert.deepEqual(next.render.sfxCustom, project.render.sfxCustom);
    assert.equal(next.render.sfxVolume, .4);
  }
});

test("each transition sound obeys its own switch without silencing or creating unrelated events", () => {
  const first: FinalShot = { id: 1, from: 0, duration: 200, transition: "cut", motion: "push", shotType: "中景", src: "" };
  for (const [transition, motion, slot] of [
    ["cut", "push", "whoosh"], ["fade", "push", "whoosh"], ["whip", "push", "whoosh"],
    ["zoom", "push", "whoosh"], ["fade", "impact", "thud"], ["glitch", "push", "glitch"], ["flash", "push", "shimmer"],
  ] as const) {
    const shots = [first, { ...first, id: 2, from: 200, transition, motion }];
    assert.equal(sfxCues(shots, { src: n => n, groups: { keyword: false } })[0].name, slot);
    assert.deepEqual(sfxCues(shots, { src: n => n, enabled: { [slot]: false }, groups: { keyword: false } }), []);
    assert.equal(sfxCues(shots, { src: n => n, enabled: { hit: false, pop: false, ding: false }, groups: { keyword: false } })[0].name, slot);
  }
});

test("opening, big text and ending obey individual switches and the master mute in final props", () => {
  const text = "开头一句。重点句子。";
  const shots = [normalizeShot({ narration: text, emphasis: "重点句子", imagePrompt: "test" }, 0)];
  const words = Array.from(text).map((word, i) => ({ word, startTime: i * .6, endTime: i * .6 + .5 }));
  const input = { ratio: "16:9" as const, shots, meta: { ...emptyMeta, hook: "开头" }, words, audioSeconds: 8, imageSrc: () => "", sfxSrc: (name: string) => name, style: "温情漫画解说" };
  const render = { ...defaultRender, sfxEnabled: resolveSfxEnabled({}) };
  const baseline = buildFinalProps({ ...input, render });
  for (const slot of ["hit", "pop", "ding"] satisfies SfxSlot[]) {
    assert.ok(baseline.sfx.some(s => s.name === slot));
    const disabled = buildFinalProps({ ...input, render: { ...render, sfxEnabled: { ...render.sfxEnabled, [slot]: false } } });
    assert.ok(disabled.sfx.every(s => s.name !== slot));
    assert.ok(disabled.sfx.some(s => s.name !== slot));
  }
  const noEvents = buildFinalProps({ ...input, style: "扁平美漫解说", render: { ...render, showHook: false, showEndCard: false } });
  assert.deepEqual(noEvents.sfx, [], "enabled sounds do not invent absent visual events");
  assert.deepEqual(buildFinalProps({ ...input, render: { ...render, sfx: false } }).sfx, []);
});
