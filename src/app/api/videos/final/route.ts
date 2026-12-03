import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ensureImageAsset } from "@/lib/assets";
import { findBgm } from "@/lib/bgm";
import { buildFinalProps } from "@/lib/final-props";
import { probeDuration } from "@/lib/media";
import { getProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
import { sfxNames, sfxWav } from "@/lib/sfx";
import { speechPath, type SpeechAsset } from "@/lib/speech-assets";
import { toSrt } from "@/lib/subtitles";
import { wordsFromCaptions } from "@/lib/timeline";
import { activeJobs, jobPath, renderDirectory, writeJob, type VideoJob } from "@/lib/video-jobs";
export const runtime = "nodejs";

export async function POST(request: Request) {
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
    const active = activeJobs();
    const signature = JSON.stringify({ shots, tasks: project.tasks, meta, render, ratio: config.ratio, speech: project.speechId });
    const existing = active.find(j => j.kind === "final" && j.projectId === project.id && j.signature === signature);
    if (existing) return Response.json(existing, { status: 202 });
    if (active.length >= 2) throw new Error("已有两个渲染任务在进行，请等待完成后再试。");

    const id = randomUUID(), directory = renderDirectory(id);
    await mkdir(directory, { recursive: true });
    const images: Record<number, string> = {};
    for (const shot of shots) {
      const file = await ensureImageAsset(project.tasks[shot.id]).catch(() => { throw new Error(`分镜 ${shot.id} 的图片尚未完成。`); });
      images[shot.id] = `shot-${shot.id}${path.extname(file)}`;
      await copyFile(file, path.join(directory, images[shot.id]));
    }
    await copyFile(speechPath(project.speechId, "mp3"), path.join(directory, "narration.mp3"));
    let bgmSrc: string | undefined;
    if (render.bgmId) {
      const bgm = await findBgm(render.bgmId);
      await copyFile(bgm.file, path.join(directory, `bgm.${bgm.extension}`));
      bgmSrc = `static:bgm.${bgm.extension}`;
    }
    if (render.sfx) await Promise.all(sfxNames.map(name => writeFile(path.join(directory, `sfx-${name}.wav`), sfxWav(name))));
    const audioSeconds = await probeDuration(path.join(directory, "narration.mp3"));
    const words = speech.words?.length ? speech.words : wordsFromCaptions(speech.captions);
    const video = buildFinalProps({ ratio: config.ratio, shots, meta, render, words, audioSeconds, imageSrc: s => `static:${images[s.id]}`, narrationSrc: "static:narration.mp3", bgmSrc, sfxSrc: name => `static:sfx-${name}.wav` });
    const cover = { src: `static:${images[shots[0].id]}`, coverText: video.coverText, title: meta.title, ratio: config.ratio };
    await writeFile(jobPath(id, "props.json"), JSON.stringify({ video, cover }));
    await writeFile(jobPath(id, "srt"), toSrt(speech.captions));
    const job: VideoJob = { id, kind: "final", projectId: project.id, signature, imageTaskId: "", shotId: 0, ratio: config.ratio, seconds: video.durationInFrames / 30, motion: "final", hasAudio: true, hasSubtitles: true, hasBgm: !!bgmSrc, status: "queued", progress: 0, stage: "等待渲染成片", createdAt: Date.now(), updatedAt: Date.now() };
    writeJob(job);
    const child = spawn(process.execPath, ["--import", pathToFileURL(path.resolve("scripts/hide-child-windows.mjs")).href, "--import", "tsx", path.resolve("scripts/render-final.mts"), id], { cwd: process.cwd(), env: process.env, detached: true, windowsHide: true, stdio: "ignore" });
    child.on("error", () => { job.status = "failed"; job.stage = "无法启动渲染进程，请检查 Node.js 和 tsx。"; writeJob(job); });
    child.unref();
    return Response.json(job, { status: 202 });
  } catch (error) { return errorResponse(error); }
}
