import "server-only";
import { readFile } from "node:fs/promises";
import { findImageAsset } from "./assets";
import { defaultRender, normalizeRender, type Project } from "./projects";
import { locatePublicProject, PublicProjectNotFound } from "./public-projects";
import { inWorkspace } from "./studio-data";
import { readJob } from "./video-jobs";
import { speechPath } from "./speech-assets";
import { findBgm } from "./bgm";
import { sfxSlots } from "./sfx";
import { renderSignature } from "./render-signature";
import { publicProjectApi, type PublicWorkbench } from "./public-workbench-types";
import type { Job } from "./client";

const mediaUrl = (id: string, kind: string) => publicProjectApi(id, `media/${kind}`);
const missing = () => new PublicProjectNotFound("Public project unavailable");

/** The same workbench data shape, with opaque source IDs replaced by project-local aliases. */
export async function getPublicWorkbench(id: string): Promise<PublicWorkbench> {
  const { owner, project: source } = await locatePublicProject(id);
  return inWorkspace(owner, async () => {
    const states: PublicWorkbench["states"] = {}, tasks: Project["tasks"] = {};
    for (const shot of source.shots) if (source.tasks[shot.id]) {
      const alias = `public-shot-${shot.id}`;
      tasks[shot.id] = alias;
      const file = await findImageAsset(source.tasks[shot.id]).catch(() => undefined);
      states[alias] = file ? { status: "completed", progress: 100, url: `${mediaUrl(id, "image")}?shot=${shot.id}` } : { status: "pending", progress: 0 };
    }
    const coverTasks: { "3:4"?: string; "4:3"?: string } = {};
    for (const [ratio, kind] of [["3:4", "cover-3x4"], ["4:3", "cover-4x3"]] as const) {
      const sourceTask = source.covers?.tasks?.[ratio];
      if (sourceTask) {
        const alias = `public-${kind}`;
        coverTasks[ratio] = alias;
        const file = await findImageAsset(sourceTask).catch(() => undefined);
        states[alias] = file ? { status: "completed", progress: 100, url: mediaUrl(id, kind) } : { status: "pending", progress: 0 };
      }
    }
    const custom = Object.fromEntries(sfxSlots.filter(slot => source.render.sfxCustom?.[slot]).map(slot => [slot, id]));
    const render = normalizeRender(Object.fromEntries([...Object.keys(defaultRender), "sfxEnabled"].map(key => [key, (source.render as unknown as Record<string, unknown>)[key]])));
    const { ratio, pace, style, shotDensity, imageResolution, platform, genre, speechSpeed, storyboardModel, imageModel } = source.config;
    const project: Project = {
      id, name: source.name, text: source.text, config: { ratio, pace, style, shotDensity, imageResolution, platform, genre, speechSpeed, storyboardModel, imageModel }, meta: source.meta, shots: source.shots, tasks,
      render: { ...render, bgmId: source.render.bgmId ? id : undefined, sfxCustom: Object.keys(custom).length ? custom : undefined },
      createdAt: source.createdAt, updatedAt: source.updatedAt, step: source.step, isPublic: true,
      speechId: source.speechId ? id : undefined, finalVideoId: source.finalVideoId ? id : undefined,
      covers: source.covers ? { shotId: source.covers.shotId, jobId: source.covers.jobId ? id : undefined, ...(source.covers.prompt ? { prompt: source.covers.prompt } : {}), ...(Object.keys(coverTasks).length ? { tasks: coverTasks } : {}) } : undefined,
      staleImages: source.staleImages, speechStale: source.speechStale, publish: source.publish, revision: 0,
    };
    project.coverUrl = Object.values(states).find(s => s.url)?.url;
    const coverShotId = source.covers?.shotId ?? source.shots[0]?.id;
    const coverSignature = (task: string | undefined) => JSON.stringify({ task, coverText: (source.meta.coverText || source.meta.hook || source.meta.title).trim(), title: (source.meta.coverSubtitle ?? "").trim() });
    const summarize = (jobId: string | undefined, kind: "final" | "covers"): Job | undefined => {
      if (!jobId) return;
      try {
        const job = readJob(jobId);
        if (job.id !== jobId || job.projectId !== id || job.kind !== kind) return;
        let signature = "historical";
        if (kind === "final" && job.signature === renderSignature(source)) signature = renderSignature(project);
        if (kind === "covers" && job.signature === coverSignature(source.tasks[coverShotId])) signature = coverSignature(tasks[coverShotId]);
        return { id, kind, status: job.status, stage: ({ queued: "等待渲染", rendering: "正在渲染", completed: "已完成", failed: "制作未完成" })[job.status], progress: job.progress, seconds: job.seconds, ratio: job.ratio, hasCover: job.hasCover, hasBgm: job.hasBgm,
          url: job.status === "completed" ? mediaUrl(id, kind === "final" ? "video" : "cover-3x4") : undefined,
          signature };
      } catch { return; }
    };
    return { project, states, job: summarize(source.finalVideoId, "final"), coversJob: summarize(source.covers?.jobId, "covers") };
  });
}

export async function publicWorkbenchData(id: string, kind: string) {
  if (kind === "snapshot") return getPublicWorkbench(id);
  if (kind === "final" || kind === "covers") {
    const snapshot = await getPublicWorkbench(id);
    const job = kind === "final" ? snapshot.job : snapshot.coversJob;
    if (job) return job;
    throw missing();
  }
  const { owner, project } = await locatePublicProject(id);
  return inWorkspace(owner, async () => {
    if (kind === "speech" && project.speechId) {
      const asset = JSON.parse(await readFile(speechPath(project.speechId, "json"), "utf8"));
      return { words: asset.words, captions: asset.captions };
    }
    if (kind === "bgm" && project.render.bgmId) {
      await findBgm(project.render.bgmId);
      return { name: "项目背景音乐", url: publicProjectApi(id, "media/bgm") };
    }
    throw missing();
  });
}
