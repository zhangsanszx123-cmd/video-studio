import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { captionFonts, captionFontPath, normalizeCaptionFont } from "./caption-fonts";
import { defaultRender, emptyMeta, normalizeRender } from "./projects";
import { buildFinalProps } from "./final-props";

test("legacy and invalid font choices use the bundled default; choices survive normalization and props", () => {
  for (const invalid of [undefined, null, "../font.ttf", "toString", "__proto__"]) {
    assert.equal(normalizeCaptionFont(invalid), "sans");
    assert.equal(normalizeRender({ captionFont: invalid }).captionFont, "sans");
  }
  for (const font of Object.keys(captionFonts)) {
    const render = normalizeRender({ ...defaultRender, captionFont: font });
    assert.equal(render.captionFont, font);
    const props = buildFinalProps({ ratio: "16:9", render, shots: [], words: [], meta: emptyMeta, audioSeconds: 1, imageSrc: () => "" });
    assert.equal(props.captionFont, font);
    assert.equal(props.captionStyle, defaultRender.captionStyle);
    assert.equal(props.captionSize, defaultRender.captionSize);
  }
});

test("all selectable fonts ship original verified files and OFL license texts", () => {
  const root = path.resolve("public/fonts/captions");
  const sources: { file: string; sha256: string }[] = JSON.parse(readFileSync(path.join(root, "sources.json"), "utf8"));
  for (const font of Object.keys(captionFonts)) {
    const file = path.resolve("public", captionFontPath(font));
    const receipt = sources.find(s => path.basename(file) === s.file);
    assert.ok(receipt);
    assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex"), receipt.sha256);
  }
  for (const name of ["SourceHanSans", "SourceHanSerif", "LXGWWenKai", "SmileySans"]) {
    assert.match(readFileSync(path.join(root, `${name}-LICENSE.txt`), "utf8"), /SIL OPEN FONT LICENSE Version 1.1/);
  }
});
