import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { errorResponse, requiredEnv } from "@/lib/providers";
import { jobDirectory, motions, readJob, writeJob, type VideoJob } from "@/lib/video-jobs";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    requiredEnv("TOAPIS_API_KEY");
    const data = await request.json();
    if (typeof data.imageTaskId !== "string" || !/^[a-zA-Z0-9_-]{1,200}$/.test(data.imageTaskId)) throw new Error("请先生成分镜图。");
    if (!["9:16", "16:9"].includes(data.ratio) || !motions.includes(data.motion)) throw new Error("请选择正确的画面比例和运镜。");
    if (!Number.isFinite(data.seconds) || data.seconds < 2 || data.seconds > 15) throw new Error("分镜时长需为2到15秒。");
    let files: string[] = []; try { files = readdirSync(jobDirectory); } catch {}
    const active = files.filter(f => f.endsWith(".json")).map(f => readJob(f.slice(0, -5))).filter(j => ["queued", "rendering"].includes(j.status) && Date.now() - j.updatedAt < 15 * 60_000);
    const existing=active.find(j=>j.imageTaskId===data.imageTaskId&&j.ratio===data.ratio&&j.seconds===data.seconds&&j.motion===data.motion);
    if(existing)return Response.json(existing,{status:202});
    if (active.length >= 2) throw new Error("已有两个分镜正在渲染，请等待完成后再试。");
    const job: VideoJob = { id: randomUUID(), imageTaskId: data.imageTaskId, shotId: Number(data.shotId) || 1, ratio: data.ratio, seconds: data.seconds, motion: data.motion, status: "queued", progress: 0, stage: "等待 Remotion 渲染", createdAt: Date.now(), updatedAt: Date.now() };
    writeJob(job);
    const child = spawn(process.execPath, ["--import", pathToFileURL(path.resolve("scripts/hide-child-windows.mjs")).href, "--import", "tsx", path.resolve("scripts/render-shot.mts"), job.id], {
      cwd: process.cwd(), env: process.env, detached: true, windowsHide: true, stdio: "ignore",
    });
    child.on("error", () => { job.status = "failed"; job.stage = "无法启动渲染进程，请检查 Node.js 和 tsx。"; writeJob(job); });
    child.unref();
    return Response.json(job, { status: 202 });
  } catch (error) { return errorResponse(error); }
}
