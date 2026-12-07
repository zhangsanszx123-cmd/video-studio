import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, mkdtemp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { assetVariantDirectory, resolveImageVariant } from "./assets";
import { parseImageVariant, withImageVariant } from "./image-variant";
import { createProject, deleteProject } from "./project-store";
import { inWorkspace, workspaceFor } from "./studio-data";

const execute = promisify(execFile);

test("parseImageVariant and withImageVariant only accept thumb/preview on internal image URLs", () => {
  assert.equal(parseImageVariant("thumb"), "thumb");
  assert.equal(parseImageVariant("preview"), "preview");
  assert.equal(parseImageVariant("full"), undefined);
  assert.equal(parseImageVariant("../etc"), undefined);
  assert.equal(parseImageVariant(null), undefined);

  assert.equal(withImageVariant("/api/assets/tsk_123", "thumb"), "/api/assets/tsk_123?variant=thumb");
  assert.equal(withImageVariant("/api/public/projects/abc/media/image?shot=2", "preview"), "/api/public/projects/abc/media/image?shot=2&variant=preview");
  assert.equal(withImageVariant("/api/public/projects/abc/media/image?shot=2&variant=thumb", "preview"), "/api/public/projects/abc/media/image?shot=2&variant=preview");
  assert.equal(withImageVariant("/api/videos/job-1/file?type=cover", "thumb"), "/api/videos/job-1/file?type=cover");
  assert.equal(withImageVariant("https://example.com/a.png", "thumb"), "https://example.com/a.png");
});

test("resolveImageVariant creates cached downscaled variants, falls back safely, and cleans up on project deletion", async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), "studio-variants-"));
  process.env.VIDEO_STUDIO_DATA_DIR = root;
  t.after(() => rm(root, { recursive: true, force: true }));

  const owner = { id: randomUUID(), legacyWorkspace: false };
  const base = workspaceFor(owner);
  await mkdir(path.join(base, "assets"), { recursive: true });
  await mkdir(path.join(base, "image-tasks"), { recursive: true });

  const taskId = "tsk_variant_test";
  const source = path.join(base, "assets", `${taskId}.png`);
  await execute(process.env.FFMPEG_PATH || "ffmpeg", [
    "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=1600x900:duration=1", "-frames:v", "1", source,
  ], { windowsHide: true, timeout: 30_000 });
  await writeFile(path.join(base, "image-tasks", taskId), "");

  const project = await inWorkspace(owner, () => createProject({
    name: "变体清理测试",
    text: "测试文本",
    shots: [{ id: 1, narration: "测试文本", imagePrompt: "测试" }],
    tasks: { 1: taskId },
  }));

  await inWorkspace(owner, async () => {
    const origSize = (await stat(source)).size;
    const thumb = await resolveImageVariant(taskId, source, "thumb");
    const preview = await resolveImageVariant(taskId, source, "preview");
    assert.ok(thumb.type === "image/webp" || thumb.type === "image/jpeg");
    assert.ok(preview.type === "image/webp" || preview.type === "image/jpeg");
    assert.ok(thumb.file.startsWith(assetVariantDirectory()));
    assert.ok((await stat(thumb.file)).size < origSize);
    assert.ok((await stat(preview.file)).size < origSize);

    // Repeat call hits disk cache without error even if ffmpeg is unavailable.
    const previousFfmpeg = process.env.FFMPEG_PATH;
    process.env.FFMPEG_PATH = path.join(root, "missing-ffmpeg");
    try {
      const cached = await resolveImageVariant(taskId, source, "thumb");
      assert.equal(cached.file, thumb.file);
      // Uncached task gracefully falls back to original file when ffmpeg fails.
      const fallbackTask = "tsk_fallback_test";
      const fallbackSource = path.join(base, "assets", `${fallbackTask}.png`);
      await writeFile(fallbackSource, "not-a-real-image");
      const fallback = await resolveImageVariant(fallbackTask, fallbackSource, "thumb");
      assert.equal(fallback.file, fallbackSource);
      assert.equal(fallback.type, "image/png");
    } finally {
      if (previousFfmpeg === undefined) delete process.env.FFMPEG_PATH;
      else process.env.FFMPEG_PATH = previousFfmpeg;
    }

    await deleteProject(project.id);
    await assert.rejects(access(thumb.file));
    await assert.rejects(access(preview.file));
  });
});
