import { withWorkspaceMutation } from "@/lib/workspace-mutation";
import { workspaceRoot } from "@/lib/studio-data";
import { studioRoute } from "@/lib/session";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ensureImageAsset } from "@/lib/assets";
import { withLock } from "@/lib/lock";
import { getProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
import { activeJobs, activeRenderCount, jobPath, renderDirectory, writeJob, type VideoJob } from "@/lib/video-jobs";
import type { CoverProps } from "@/remotion/FinalVideo";
export const runtime = "nodejs";

/** Renders the Douyin publish covers (3:4 portrait and 4:3 landscape) from one shot image. */
export const POST = studioRoute((request: Request) => withWorkspaceMutation(async () => {
  try {
    const { projectId } = await request.json();
    if (typeof projectId !== "string") throw new Error("缺少项目。");
    const project = await getProject(projectId);
    if (!project.shots.length) throw new Error("请先拆分分镜。");
    const shot = project.shots.find(s => s.id === project.covers?.shotId && project.tasks[s.id]) ?? project.shots.find(s => project.tasks[s.id]);
    if (!shot) throw new Error("还没有可用的分镜图片，请先生成画面。");
    const coverText = (project.meta.coverText || project.meta.hook || project.meta.title).trim(), title = project.meta.title.trim();
    if (!coverText && !title) throw new Error("请先填写封面大字或视频标题。");
    const signature = JSON.stringify({ task: project.tasks[shot.id], coverText, title });
    const id = randomUUID(), directory = renderDirectory(id);
    const job: VideoJob = { id, kind: "covers", projectId: project.id, signature, imageTaskId: project.tasks[shot.id], shotId: shot.id, ratio: project.config.ratio, seconds: 0, motion: "covers", status: "queued", progress: 0, stage: "等待生成封面", createdAt: Date.now(), updatedAt: Date.now() };
    const existing = await withLock("final-render", async () => {
      const active = activeJobs();
      const duplicate = active.find(j => j.kind === "covers" && j.projectId === project.id && j.signature === signature);
      if (duplicate) return duplicate;
      if (activeRenderCount() >= Math.max(1, Math.min(2, Number(process.env.MAX_ACTIVE_RENDERS) || 2))) throw new Error("已有两个渲染任务在进行，请等待完成后再试。");
      writeJob(job);
      return null;
    });
    if (existing) return Response.json(existing, { status: 202 });
    try {
      await mkdir(directory, { recursive: true });
      const file = await ensureImageAsset(project.tasks[shot.id]).catch(() => { throw new Error("封面所用的分镜图片尚未完成。"); });
      const image = `cover-src${path.extname(file)}`;
      await copyFile(file, path.join(directory, image));
      const base = { src: `static:${image}`, coverText, title };
      const covers: Record<string, CoverProps> = { "cover-3x4": { ...base, ratio: "3:4" }, "cover-4x3": { ...base, ratio: "4:3" } };
      await writeFile(jobPath(id, "props.json"), JSON.stringify({ covers }));
      const child = spawn(process.execPath, ["--import", pathToFileURL(path.resolve("scripts/hide-child-windows.mjs")).href, "--import", "tsx", path.resolve("scripts/render-covers.mts"), id], { cwd: process.cwd(), env: { ...process.env, VIDEO_STUDIO_DATA_DIR: workspaceRoot() }, detached: true, windowsHide: true, stdio: "ignore" });
      child.on("error", () => { job.status = "failed"; job.stage = "无法启动渲染进程，请检查 Node.js 和 tsx。"; writeJob(job); rm(directory, { recursive: true, force: true }).catch(() => {}); });
      child.unref();
      return Response.json(job, { status: 202 });
    } catch (error) {
      job.status = "failed"; job.stage = error instanceof Error ? error.message : "封面准备失败，请重试。"; writeJob(job);
      await rm(directory, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  } catch (error) { return errorResponse(error); }
}));
