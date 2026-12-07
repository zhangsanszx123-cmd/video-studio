import { imageFailed, type ImageState } from "./client";
import type { Project } from "./projects";
import type { Shot } from "./contracts";

export function imagePayload(project: Project, shot: Shot) {
  return { projectId: project.id, shotId: shot.id, previousTaskId: project.tasks[shot.id] || "", prompt: shot.imagePrompt, visualBible: project.meta.visualBible, shotType: shot.shotType, style: project.config.style, ratio: project.config.ratio, resolution: project.config.imageResolution || "1k" };
}

/** Failed tasks require an explicit per-shot regeneration, never an automatic paid retry. */
export function shotsNeedingImages(project: Project, states: Record<string, ImageState>) {
  return project.shots.filter(s => (!project.tasks[s.id] || project.staleImages?.includes(s.id)) && !imageFailed(states[project.tasks[s.id]]));
}

/** Save each success immediately, then report failures after every in-flight request settles. */
export async function submitImageBatch<T>(items: T[], submit: (item: T) => Promise<string>, remember: (item: T, id: string) => Promise<void>) {
  const results = await Promise.allSettled(items.map(async item => {
    const id = await submit(item);
    await remember(item, id);
  }));
  const failure = results.find(r => r.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
}
