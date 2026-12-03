import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export const jobDirectory = path.join(process.cwd(), ".local", "video-jobs");
export const motions = ["push", "pull", "left", "right", "up", "orbit", "impact"] as const;
export type VideoJob = {
  id: string; imageTaskId: string; shotId: number; ratio: "9:16" | "16:9"; seconds: number; motion: string;
  status: "queued" | "rendering" | "completed" | "failed"; progress: number; stage: string; createdAt: number; updatedAt: number;
  sourceJobIds?: string[]; hasAudio?: boolean; hasSubtitles?: boolean; subtitleFontSize?: number;
  /** "final" jobs are whole-video Remotion renders; absent for per-shot and legacy FFmpeg jobs. */
  kind?: "final" | "covers"; projectId?: string; hasCover?: boolean; hasBgm?: boolean; signature?: string;
  workerPid?: number;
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
export function replaceRenderFile(source: string, target: string) {
  // Windows can briefly deny replacement while another process is reading the destination.
  const wait = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; ; attempt++) {
    try { renameSync(source, target); return; }
    catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (process.platform !== "win32" || attempt >= 5 || !["EPERM", "EACCES", "EBUSY"].includes(code ?? "")) throw error;
      Atomics.wait(wait, 0, 0, 25 * 2 ** attempt);
    }
  }
}
export function writeJob(job: VideoJob) {
  mkdirSync(jobDirectory, { recursive: true });
  const file = jobPath(job.id);
  const pending = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(pending, JSON.stringify({ ...job, updatedAt: Date.now() }));
    replaceRenderFile(pending, file);
  } finally {
    try { rmSync(pending, { force: true }); } catch { /* Best effort if the filesystem is busy. */ }
  }
}
export function isVideoJobActive(job: VideoJob, now = Date.now()) {
  if (job.status !== "queued" && job.status !== "rendering") return false;
  if (now - job.updatedAt >= 15 * 60_000) return false;
  const pid = job.workerPid;
  if (typeof pid !== "number" || !Number.isSafeInteger(pid) || pid <= 0) return true;
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code !== "ESRCH"; }
}
export function activeJobs() {
  let files: string[] = []; try { files = readdirSync(jobDirectory); } catch {}
  return files.filter(f => f.endsWith(".json") && ID.test(f.slice(0, -5))).map(f => { try { return readJob(f.slice(0, -5)); } catch { return null; } })
    .filter((j): j is VideoJob => !!j && isVideoJobActive(j));
}
