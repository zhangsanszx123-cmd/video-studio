import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCoverPrompt } from "./cover-prompt";

test("buildCoverPrompt fills dynamic title, subtitle, and aspect ratio into the fixed cover typography prompt", () => {
  const portrait = buildCoverPrompt({
    coverText: "顶级不在乎",
    subtitle: "真正的不在乎是拿回主动权",
    ratio: "3:4",
  });
  assert.ok(portrait.includes("基于上传的原图制作抖音封面，只添加文字排版。"));
  assert.ok(portrait.includes("主标题：顶级不在乎"));
  assert.ok(portrait.includes("副标题：真正的不在乎是拿回主动权"));
  assert.ok(portrait.includes("封面比例：3:4（竖版）"));
  assert.ok(portrait.includes("中文粗笔手写海报字"));

  const landscape = buildCoverPrompt({
    coverText: "别把看透当本事",
    subtitle: "别把看透当本事",
    ratio: "4:3",
  });
  assert.ok(landscape.includes("主标题：别把看透当本事"));
  assert.ok(landscape.includes("副标题：（无，省略副标题）"));
  assert.ok(landscape.includes("封面比例：4:3（横版）"));
});

test("handwritten covers preserve dynamic titles of different lengths without inserting example text", () => {
  for (const ratio of ["3:4", "4:3"] as const) {
    for (const coverText of [" 放下 ", "顶级不在乎", "画质不是入场券", "别让别人的一句话毁掉你一整天"]) {
      const prompt = buildCoverPrompt({ coverText, subtitle: "", ratio });
      assert.ok(prompt.includes(`主标题：${coverText.trim()}\n`));
      assert.ok(prompt.includes("副标题：（无，省略副标题）"));
      assert.ok(prompt.includes("不能套用固定字数、固定分行或固定关键词"));
      assert.ok(!prompt.includes("{{"));
      if (coverText !== "画质不是入场券") assert.ok(!prompt.includes("画质不是入场券"));
    }
  }
});
