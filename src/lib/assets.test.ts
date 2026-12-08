import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedImageUrl, ensureImageAsset, queryImageTask, rememberImageTask } from "./assets";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { normalizeConfig } from "./projects";

test("provider image hosts are allowed, everything else is rejected", () => {
  for (const ok of ["https://files.toapis.xyz/a.png", "https://toapis.cn/x.png", "https://cdn.toapis.com/y.webp"]) assert.equal(allowedImageUrl(ok).href, ok);
  for (const bad of ["http://files.toapis.xyz/a.png", "https://toapis.xyz.evil.com/a.png", "https://eviltoapis.xyz/a.png", "https://example.com/a.png"]) assert.throws(() => allowedImageUrl(bad), /允许的素材域名/);
});

test("retired local provider keeps cached images and never queries another provider", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "studio-retired-provider-"));
  const previous = process.env.VIDEO_STUDIO_DATA_DIR;
  process.env.VIDEO_STUDIO_DATA_DIR = root;
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected provider call"); });
  try {
    const config = normalizeConfig({ imageProvider: "flowpilot", flowpilotModel: "old-model", ratio: "16:9" });
    assert.equal("imageProvider" in config, false);
    assert.equal("flowpilotModel" in config, false);
    assert.equal(config.ratio, "16:9");
    const id = "flowpilot_historical";
    await rememberImageTask(id);
    await assert.rejects(queryImageTask(id), /已停用/);
    await mkdir(path.join(root, "assets"), { recursive: true });
    const file = path.join(root, "assets", `${id}.png`);
    await writeFile(file, "existing image");
    assert.equal(await ensureImageAsset(id), file);
    assert.equal(fetch.mock.callCount(), 0);
  } finally {
    if (previous === undefined) delete process.env.VIDEO_STUDIO_DATA_DIR; else process.env.VIDEO_STUDIO_DATA_DIR = previous;
    await rm(root, { recursive: true, force: true });
  }
});
