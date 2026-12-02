import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { speechPath, type SpeechAsset } from "@/lib/speech-assets";
import { toAss } from "@/lib/subtitles";
import path from "node:path";
import { readJob, writeJob, jobPath, type VideoJob } from "@/lib/video-jobs";
import { errorResponse } from "@/lib/providers";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 35 * 1024 * 1024) throw new Error("配音文件不能超过30MB。");
    const form = await request.formData();
    const ids = JSON.parse(String(form.get("jobIds") || "null"));
    if (!Array.isArray(ids) || !ids.length || ids.length > 24 || ids.some(id => typeof id !== "string")) throw new Error("请选择1到24个分镜视频。");
    const sources = ids.map(id => readJob(id));
    if (sources.some(j => j.status !== "completed" || j.motion === "merge")) throw new Error("请先完成全部分镜视频的渲染。");
    if (sources.some(j => j.ratio !== sources[0].ratio)) throw new Error("分镜画面比例不一致，请先统一比例重新渲染。");
    const audio = form.get("audio");
    const speechId = form.get("speechId");
    const subtitles = form.get("subtitles") !== "false";
    const subtitleFontSize = form.has("subtitleFontSize") ? Number(form.get("subtitleFontSize")) : 56;
    if (!Number.isInteger(subtitleFontSize) || subtitleFontSize < 24 || subtitleFontSize > 96) throw new Error("字幕字号需为24到96之间的整数。");
    let speech: SpeechAsset | undefined;
    if (typeof speechId === "string" && speechId) {
      speech = JSON.parse(await readFile(speechPath(speechId,"json"),"utf8"));
      if (!speech?.captions?.length) throw new Error("配音缺少字幕时间戳，请重新生成配音。");
    }
    if (subtitles && !speech) throw new Error("带字幕合成需要已生成的配音时间戳，请先生成配音。");
    if (audio && (!(audio instanceof File) || audio.size > 30 * 1024 * 1024 || audio.size === 0)) throw new Error("配音文件无效或超过30MB。");
    const job: VideoJob = { id: randomUUID(), imageTaskId: "", shotId: 0, ratio: sources[0].ratio, seconds: sources.reduce((n,j)=>n+j.seconds,0), motion: "merge", sourceJobIds: ids, hasAudio: !!speech || audio instanceof File, hasSubtitles: subtitles && !!speech, status: "queued", progress: 0, stage: "等待合成完整视频", createdAt: Date.now(), updatedAt: Date.now() };
    job.subtitleFontSize = subtitleFontSize;
    writeJob(job);
    if (speech && typeof speechId === "string") {
      await copyFile(speechPath(speechId,"mp3"),jobPath(job.id,"mp3"));
      if(subtitles) await writeFile(jobPath(job.id,"ass"),toAss(speech.captions,job.ratio,subtitleFontSize));
    } else if (audio instanceof File) await writeFile(jobPath(job.id, "mp3"), new Uint8Array(await audio.arrayBuffer()));
    const child = spawn(process.execPath, ["--import", "tsx", path.resolve("scripts/compose-video.mts"), job.id], { cwd: process.cwd(), env: process.env, detached: true, windowsHide: true, stdio: "ignore" });
    child.on("error", () => { job.status = "failed"; job.stage = "无法启动视频合成进程。"; writeJob(job); });
    child.unref();
    return Response.json(job, { status: 202 });
  } catch (error) { return errorResponse(error); }
}
