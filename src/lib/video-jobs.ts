import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export const jobDirectory = path.join(process.cwd(), ".local", "video-jobs");
export const motions = ["push", "pull", "left", "right", "up", "orbit", "impact"] as const;
export type VideoJob = {
  id: string; imageTaskId: string; shotId: number; ratio: "9:16" | "16:9"; seconds: number; motion: string;
  status: "queued" | "rendering" | "completed" | "failed"; progress: number; stage: string; createdAt: number; updatedAt: number;
  sourceJobIds?: string[]; hasAudio?: boolean; hasSubtitles?: boolean; subtitleFontSize?: number;
  /** "final" jobs are whole-video Remotion renders; absent for per-shot and legacy FFmpeg jobs. */
  kind?: "final" | "covers"; projectId?: string; hasCover?: boolean; hasBgm?: boolean; signature?: string;
};
const ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function jobPath(id: string, extension = "json") {
  if (!ID.test(id)) throw new Error("视频任务 ID 无效。");
  return path.join(jobDirectory, `${id}.${extension}`);
}
/** Per-job Remotion publicDir holding copies of the images and audio the render needs. */
export function renderDirectory(id: string) {
  if (!ID.test(id)) throw new Error("视频任务 ID 无效。");
  return path.join(process.cwd(), ".local", "render", id);
}
export function readJob(id: string): VideoJob { return JSON.parse(readFileSync(jobPath(id), "utf8")); }
export function writeJob(job: VideoJob) {
  mkdirSync(jobDirectory, { recursive: true });
  const file = jobPath(job.id);
  writeFileSync(`${file}.tmp`, JSON.stringify({ ...job, updatedAt: Date.now() }));
  renameSync(`${file}.tmp`, file);
}
export function activeJobs() {
  let files: string[] = []; try { files = readdirSync(jobDirectory); } catch {}
  return files.filter(f => f.endsWith(".json") && ID.test(f.slice(0, -5))).map(f => { try { return readJob(f.slice(0, -5)); } catch { return null; } })
    .filter((j): j is VideoJob => !!j && ["queued", "rendering"].includes(j.status) && Date.now() - j.updatedAt < 15 * 60_000);
}
