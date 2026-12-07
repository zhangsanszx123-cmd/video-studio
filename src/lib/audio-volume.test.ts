import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeNarrationVolume } from "./audio-volume";
import { defaultConfig, defaultRender, emptyMeta, normalizeRender, type Project } from "./projects";
import { previewProps } from "./preview";
import { buildFinalProps } from "./final-props";

test("legacy narration stays at full volume and invalid values cannot enter the render", () => {
  for (const value of [undefined, null, "0.5", NaN, Infinity, -1, 2.01]) {
    assert.equal(normalizeNarrationVolume(value), 1);
    assert.equal(normalizeRender({ narrationVolume: value }).narrationVolume, 1);
  }
});

test("narration gain and mute survive saved settings and reach both preview and export independently", () => {
  for (const gain of [0, .5, 1, 1.5, 2]) {
    const render = normalizeRender(JSON.parse(JSON.stringify({ ...defaultRender, narrationVolume: gain, bgmVolume: .3, sfxVolume: .6 })));
    const project = { config: defaultConfig, render, shots: [], tasks: {}, meta: emptyMeta } as unknown as Project;
    const preview = previewProps(project, {});
    const exported = buildFinalProps({ ratio: "16:9", render, shots: [], meta: emptyMeta, words: [], audioSeconds: 1, imageSrc: () => "" });
    for (const props of [preview, exported]) {
      assert.equal(props.narrationVolume, gain);
      assert.equal(props.bgmVolume, .3);
      assert.equal(props.sfxVolume, .6);
    }
  }
});
