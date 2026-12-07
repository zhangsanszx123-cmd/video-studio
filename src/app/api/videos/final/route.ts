import { withWorkspaceMutation } from "@/lib/workspace-mutation";
import { renderSignature } from "@/lib/render-signature";
import { captionFontPath } from "@/lib/caption-fonts";
import { workspaceRoot } from "@/lib/studio-data";
import { studioRoute } from "@/lib/session";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ensureImageAsset } from "@/lib/assets";
import { findBgm } from "@/lib/bgm";
import { buildFinalProps } from "@/lib/final-props";
import { probeDuration } from "@/lib/media";
import { getProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
import { sfxNames, sfxWav, slotOf, type SfxName } from "@/lib/sfx";
import { packOf } from "@/lib/style-packs";
import { findSfxCustom } from "@/lib/sfx-custom";
import { speechPath, type SpeechAsset } from "@/lib/speech-assets";
import { withLock } from "@/lib/lock";
import { normalizeSpeed } from "@/lib/script-check";
import { toSrt } from "@/lib/subtitles";
import { wordsFromCaptions } from "@/lib/timeline";
import { activeJobs, activeRenderCount, jobPath, renderDirectory, writeJob, type VideoJob } from "@/lib/video-jobs";
export const runtime = "nodejs";
const MAX_RENDERS = Math.max(1, Math.min(2, Number(process.env.MAX_ACTIVE_RENDERS) || 2));

export const POST = studioRoute((request: Request) => withWorkspaceMutation(async () => {
  try {
    const { projectId } = await request.json();
    if (typeof projectId !== "string") throw new Error("缺少项目。");
    const project = await getProject(projectId);
    const { shots, config, meta, render } = project;
    if (!shots.length) throw new Error("请先拆分分镜。");
    const missing = shots.filter(s => !project.tasks[s.id]).map(s => s.id);
    if (missing.length) throw new Error(`分镜 ${missing.join("、")} 还没有图片，请先生成。`);
    if (!project.speechId) throw new Error("请先生成配音。");
    const speech: SpeechAsset = JSON.parse(await readFile(speechPath(project.speechId, "json"), "utf8"));
    const narration = shots.map(s => s.narration).join("").trim();
    if (speech.text !== narration) throw new Error("旁白已修改，请重新生成配音后再渲染。");
    if (normalizeSpeed(speech.speed) !== normalizeSpeed(config.speechSpeed)) throw new Error("语速已修改，请重新生成配音后再渲染。");
    const signature = renderSignature(project);
    const id = randomUUID(), directory = renderDirectory(id);
    const job: VideoJob = { id, kind: "final", projectId: project.id, signature, imageTaskId: "", shotId: 0, ratio: config.ratio, seconds: 0, motion: "final", hasAudio: true, hasSubtitles: true, status: "queued", progress: 0, stage: "等待渲染成片", createdAt: Date.now(), updatedAt: Date.now() };
    // The duplicate/limit check and the queued job record are written under one lock, so concurrent requests cannot both pass.
    const existing = await withLock("final-render", async () => {
      const active = activeJobs();
      const duplicate = active.find(j => j.kind === "final" && j.projectId === project.id && j.signature === signature);
      if (duplicate) return duplicate;
      if (activeRenderCount() >= MAX_RENDERS) throw new Error("已有两个渲染任务在进行，请等待完成后再试。");
      writeJob(job);
      return null;
    });
    if (existing) return Response.json(existing, { status: 202 });
    try {
      await mkdir(directory, { recursive: true });
      const images: Record<number, string> = {};
      for (const shot of shots) {
        const file = await ensureImageAsset(project.tasks[shot.id]).catch(() => { throw new Error(`分镜 ${shot.id} 的图片尚未完成。`); });
        images[shot.id] = `shot-${shot.id}${path.extname(file)}`;
        await copyFile(file, path.join(directory, images[shot.id]));
      }
      await copyFile(speechPath(project.speechId, "mp3"), path.join(directory, "narration.mp3"));
      const fontPath = captionFontPath(render.captionFont);
      await mkdir(path.dirname(path.join(directory, fontPath)), { recursive: true });
      await copyFile(path.resolve("public", fontPath), path.join(directory, fontPath));
      if (packOf(config.style)) {
        const emphasisFont = captionFontPath("sans");
        await copyFile(path.resolve("public", emphasisFont), path.join(directory, emphasisFont));
      }
      // Packaged styles ship their own title font; bundle it so the render matches the browser preview.
      if (packOf(config.style)) {
        await mkdir(path.join(directory, "fonts"), { recursive: true });
        await copyFile(path.resolve("public/fonts/SourceHanSansCN-Heavy.otf"), path.join(directory, "fonts/SourceHanSansCN-Heavy.otf"));
      }
      let bgmSrc: string | undefined;
      if (render.bgmId) {
        const bgm = await findBgm(render.bgmId);
        await copyFile(bgm.file, path.join(directory, `bgm.${bgm.extension}`));
        bgmSrc = `static:bgm.${bgm.extension}`;
      }
      // Custom uploads replace a slot's built-in sound; a missing upload quietly falls back to the synthesised one.
      const sfxFiles: Partial<Record<SfxName, string>> = {};
      if (render.sfx) await Promise.all(sfxNames.map(async name => {
        const id = render.sfxCustom?.[slotOf(name)];
        if (id) {
          try { const custom = await findSfxCustom(id); sfxFiles[name] = `sfx-${name}.${custom.extension}`; await copyFile(custom.file, path.join(directory, sfxFiles[name]!)); return; } catch { delete sfxFiles[name]; }
        }
        sfxFiles[name] = `sfx-${name}.wav`; await writeFile(path.join(directory, sfxFiles[name]!), sfxWav(name));
      }));
      const audioSeconds = await probeDuration(path.join(directory, "narration.mp3"));
      const words = speech.words?.length ? speech.words : wordsFromCaptions(speech.captions);
      const video = buildFinalProps({ ratio: config.ratio, pace: config.pace, style: config.style, shots, meta, render, words, audioSeconds, imageSrc: s => `static:${images[s.id]}`, narrationSrc: "static:narration.mp3", bgmSrc, sfxSrc: name => `static:${sfxFiles[name] ?? `sfx-${name}.wav`}` });
      const cover = { src: `static:${images[shots[0].id]}`, coverText: video.coverText, title: meta.title, ratio: config.ratio };
      await writeFile(jobPath(id, "props.json"), JSON.stringify({ video, cover }));
      await writeFile(jobPath(id, "srt"), toSrt(speech.captions));
      job.seconds = video.durationInFrames / 30; job.hasBgm = !!bgmSrc;
      writeJob(job);
      const child = spawn(process.execPath, ["--import", pathToFileURL(path.resolve("scripts/hide-child-windows.mjs")).href, "--import", "tsx", path.resolve("scripts/render-final.mts"), id], { cwd: process.cwd(), env: { ...process.env, VIDEO_STUDIO_DATA_DIR: workspaceRoot() }, detached: true, windowsHide: true, stdio: "ignore" });
      child.on("error", () => { job.status = "failed"; job.stage = "无法启动渲染进程，请检查 Node.js 和 tsx。"; writeJob(job); rm(directory, { recursive: true, force: true }).catch(() => {}); });
      child.unref();
      return Response.json(job, { status: 202 });
    } catch (error) {
      // The queued record already counts against the limit; fail it and drop the partial render directory.
      job.status = "failed"; job.stage = error instanceof Error ? error.message : "渲染准备失败，请重试。"; writeJob(job);
      await rm(directory, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  } catch (error) { return errorResponse(error); }
}));
