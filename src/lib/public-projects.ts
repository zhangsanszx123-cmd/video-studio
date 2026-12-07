import "server-only";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { findImageAsset, resolveImageVariant } from "./assets";
import type { ImageVariant } from "./image-variant";
import { getProject, listProjects } from "./project-store";
import { isProjectId, type Project } from "./projects";
import { inWorkspace, studioRoot } from "./studio-data";
import { jobPath, readJob } from "./video-jobs";
import { speechPath } from "./speech-assets";
import { findBgm } from "./bgm";
import { findSfxCustom } from "./sfx-custom";
import { sfxSlots, type SfxSlot } from "./sfx";

type Owner = { id: string; legacyWorkspace: boolean };
type Located = { owner: Owner; project: Project };
export class PublicProjectNotFound extends Error {}
const missing = () => new PublicProjectNotFound("公共项目不存在或已取消公开。");

async function owners(): Promise<Owner[]> {
  const entries = await readdir(path.join(studioRoot(), "workspaces"), { withFileTypes: true }).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  return [{ id: "legacy", legacyWorkspace: true }, ...entries.filter(e => e.isDirectory() && !e.isSymbolicLink() && isProjectId(e.name)).map(e => ({ id: e.name, legacyWorkspace: false }))];
}

/** Read-only discovery; never purges drafts or contacts a generation provider. */
export async function locatePublicProject(id: string): Promise<Located> {
  if (!isProjectId(id)) throw missing();
  for (const owner of await owners()) {
    const project = await inWorkspace(owner, () => getProject(id)).catch(() => null);
    if (project?.id === id && project.isPublic === true) return { owner, project };
  }
  throw missing();
}

const mediaUrl = (id: string, kind: string) => `/api/public/projects/${id}/media/${kind}`;
const exists = async (file: string) => stat(file).then(s => s.isFile(), () => false);

export async function publicProjectMedia(id: string, kind: string, shotId?: number, slot?: string, variant?: ImageVariant) {
  const { owner, project } = await locatePublicProject(id);
  return inWorkspace(owner, async () => {
    if (kind === "image") {
      const shot = project.shots.find(s => s.id === shotId);
      const task = shot && project.tasks[shot.id];
      const file = task ? await findImageAsset(task) : undefined;
      if (file && task) return resolveImageVariant(task, file, variant);
    }
    if (["video", "final-cover", "srt"].includes(kind) && project.finalVideoId) {
      const job = readJob(project.finalVideoId);
      if (job.id === project.finalVideoId && job.kind === "final" && job.status === "completed" && job.projectId === project.id) {
        const extension = kind === "video" ? "mp4" : kind === "srt" ? "srt" : "png";
        const file = jobPath(job.id, extension);
        if (await exists(file)) return { file, type: kind === "video" ? "video/mp4" : kind === "srt" ? "text/plain; charset=utf-8" : "image/png" };
      }
    }
    if (kind === "speech" && project.speechId) {
      const file = speechPath(project.speechId, "mp3");
      if (await exists(file)) return { file, type: "audio/mpeg" };
    }
    if (kind === "cover-3x4" || kind === "cover-4x3") {
      const ratio = kind === "cover-3x4" ? "3:4" : "4:3";
      const coverTask = project.covers?.tasks?.[ratio];
      if (coverTask) {
        const file = await findImageAsset(coverTask);
        if (file) return resolveImageVariant(coverTask, file, variant);
      }
      if (project.covers?.jobId) {
        const job = readJob(project.covers.jobId);
        if (job.id === project.covers.jobId && job.projectId === project.id && job.kind === "covers" && job.status === "completed") {
          const file = jobPath(job.id, `${kind}.png`);
          if (await exists(file)) return { file, type: "image/png" };
        }
      }
    }
    if (kind === "bgm" && project.render.bgmId) { const media = await findBgm(project.render.bgmId); return { file: media.file, type: media.type }; }
    if (kind === "sfx" && sfxSlots.includes(slot as SfxSlot)) {
      const custom = project.render.sfxCustom?.[slot as SfxSlot];
      if (custom) { const media = await findSfxCustom(custom); return { file: media.file, type: media.type }; }
    }
    throw missing();
  });
}

/** Only presentation fields leave the server, never task IDs, owner IDs or render/provider records. */
async function present({ owner, project }: Located) {
  return inWorkspace(owner, async () => {
    const shots = await Promise.all(project.shots.map(async shot => {
      const task = project.tasks[shot.id];
      const available = task && await findImageAsset(task).catch(() => undefined);
      return { id: shot.id, narration: shot.narration, imagePrompt: shot.imagePrompt, imageUrl: available ? `${mediaUrl(project.id, "image")}?shot=${shot.id}` : undefined };
    }));
    const video = project.finalVideoId ? await publicProjectMedia(project.id, "video").catch(() => null) : null;
    const speech = project.speechId ? await exists(speechPath(project.speechId, "mp3")) : false;
    return { id: project.id, name: project.name, title: project.meta.title || project.name, text: project.text, style: project.config.style, ratio: project.config.ratio, updatedAt: project.updatedAt, shots, videoUrl: video ? mediaUrl(project.id, "video") : undefined, speechUrl: speech ? mediaUrl(project.id, "speech") : undefined };
  });
}

export async function getPublicProject(id: string) { return present(await locatePublicProject(id)); }
export type PublicProject = Awaited<ReturnType<typeof getPublicProject>>;


export async function listPublicProjects() {
  const collections = await Promise.all((await owners()).map(owner => inWorkspace(owner, async () => {
    const projects = await listProjects({ purgeAbandoned: false });
    return Promise.all(projects.filter(p => p.isPublic === true).map(p => present({ owner, project: p })));
  })));
  return collections.flat().sort((a, b) => b.updatedAt - a.updatedAt);
}
