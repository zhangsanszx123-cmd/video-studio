import "server-only";
import { lstat, mkdir, readFile, readdir, rename, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { isProjectId, type Project } from "./projects";
import { workspaceRoot } from "./studio-data";
import type { VideoJob } from "./video-jobs";
import { withImageAssetMutation } from "./assets";
import { defaultBgm } from "./bgm-preset";

type Kind = "assets" | "speech" | "bgm" | "sfx-custom" | "video-jobs";
type References = Record<Kind, string[]>;
const kinds: Kind[] = ["assets", "speech", "bgm", "sfx-custom", "video-jobs"];
const empty = (): References => ({ assets: [], speech: [], bgm: [], "sfx-custom": [], "video-jobs": [] });
const safeId = (kind: Kind, id: unknown): id is string => typeof id === "string" && (kind === "assets" ? /^[a-zA-Z0-9_-]{1,200}$/.test(id) : isProjectId(id));
function add(refs: References, kind: Kind, id: unknown) {
  if (kind === "bgm" && id === defaultBgm.id) return;
  if (safeId(kind, id) && !refs[kind].includes(id)) refs[kind].push(id);
}
function merge(target: References, source: References) { for (const kind of kinds) for (const id of source[kind]) add(target, kind, id); }
function collect(value: Partial<Project> & { speech?: string; task?: string }): References {
  const refs = empty();
  for (const id of Object.values(value.tasks ?? {})) add(refs, "assets", id);
  for (const id of Object.values(value.covers?.tasks ?? {})) add(refs, "assets", id);
  add(refs, "assets", value.task);
  add(refs, "speech", value.speechId ?? value.speech);
  add(refs, "bgm", value.render?.bgmId);
  for (const id of Object.values(value.render?.sfxCustom ?? {})) add(refs, "sfx-custom", id);
  add(refs, "video-jobs", value.finalVideoId); add(refs, "video-jobs", value.covers?.jobId);
  const local = value.coverUrl?.match(/^\/api\/(assets|videos)\/([a-zA-Z0-9_-]+)(?:[/?]|$)/);
  if (local) add(refs, local[1] === "assets" ? "assets" : "video-jobs", local[2]);
  return refs;
}
async function names(directory: string) {
  try { return await readdir(directory); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; }
}
async function json(file: string): Promise<unknown> {
  try { return JSON.parse(await readFile(file, "utf8")); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw new Error("素材关联记录无法读取，已停止删除，请修复记录后重试。"); }
}
/** Reject junctions/symlinks along the path before reading or recursively deleting anything. */
async function checked(...parts: string[]) {
  const root = path.resolve(workspaceRoot()), target = path.resolve(root, ...parts);
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("清理路径无效。");
  let current = root;
  for (const part of ["", ...relative.split(path.sep)]) {
    current = path.join(current, part);
    try { if ((await lstat(current)).isSymbolicLink()) throw new Error("素材目录包含链接，已停止删除。"); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
  }
  return target;
}
async function history(id: string) {
  const value = await json(await checked("project-media", `${id}.json`)) as Partial<References> | undefined;
  const refs = empty();
  if (value) for (const kind of kinds) {
    if (!Array.isArray(value[kind])) throw new Error("素材历史记录无效，已停止删除。");
    for (const item of value[kind]!) { if (!safeId(kind, item)) throw new Error("素材历史记录无效，已停止删除。"); add(refs, kind, item); }
  }
  return refs;
}
export async function rememberProjectMedia(project: Project) {
  const refs = await history(project.id); merge(refs, collect(project));
  if (!kinds.some(kind => refs[kind].length)) return;
  const directory = await checked("project-media"); await mkdir(directory, { recursive: true });
  const target = await checked("project-media", `${project.id}.json`), temporary = `${target}.${randomUUID()}.tmp`;
  try { await writeFile(temporary, JSON.stringify(refs)); await rename(temporary, target); }
  finally { await rm(temporary, { force: true }); }
}
function jobReferences(job: VideoJob) {
  const refs = empty(); add(refs, "assets", job.imageTaskId);
  for (const id of job.sourceJobIds ?? []) add(refs, "video-jobs", id);
  if (job.signature) {
    try { merge(refs, collect(JSON.parse(job.signature))); }
    catch { throw new Error("渲染素材快照无效，已停止删除。"); }
  }
  return refs;
}
function workerRunning(job: VideoJob) {
  // Do not apply the UI's 15-minute timeout: a slow worker can still be using these files.
  if (typeof job.workerPid === "number" && job.workerPid > 0) {
    try { process.kill(job.workerPid, 0); return true; } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ESRCH") return true; }
    return false;
  }
  return job.status === "queued" || job.status === "rendering";
}
export async function cleanProjectMedia(project: Project, others: Project[]) {
  const candidate = await history(project.id); merge(candidate, collect(project));
  const protectedRefs = empty();
  for (const other of others) { merge(protectedRefs, collect(other)); merge(protectedRefs, await history(other.id)); }
  // Submission receipts recover image ids lost during regenerations or before autosave.
  for (const owner of await names(await checked("image-submissions"))) {
    if (!isProjectId(owner)) continue;
    if (owner !== project.id && !others.some(other => other.id === owner)) continue;
    const refs = owner === project.id ? candidate : protectedRefs;
    for (const shot of await names(await checked("image-submissions", owner))) {
      if (!/^\d+$/.test(shot)) continue;
      for (const file of await names(await checked("image-submissions", owner, shot))) {
        if (!/^[a-f0-9]{64}\.json$/.test(file)) continue;
        const receipt = await json(await checked("image-submissions", owner, shot, file)) as { id?: unknown } | undefined;
        add(refs, "assets", receipt?.id);
      }
    }
  }
  const jobs: VideoJob[] = [];
  for (const file of await names(await checked("video-jobs"))) {
    if (!file.endsWith(".json") || !isProjectId(file.slice(0, -5))) continue;
    const job = await json(await checked("video-jobs", file)) as VideoJob;
    if (!job || job.id !== file.slice(0, -5)) throw new Error("视频任务记录无效，已停止删除。");
    jobs.push(job);
    if (job.projectId === project.id) add(candidate, "video-jobs", job.id);
    else if (others.some(other => other.id === job.projectId)) add(protectedRefs, "video-jobs", job.id);
  }
  // Include older source renders as candidates before deciding which unowned jobs must be kept.
  let expanding = true;
  while (expanding) {
    const before = JSON.stringify(candidate);
    for (const job of jobs) if (candidate["video-jobs"].includes(job.id)) merge(candidate, jobReferences(job));
    expanding = before !== JSON.stringify(candidate);
  }
  // A retained job protects its inputs and all source jobs, including transitive dependencies.
  let changed = true;
  while (changed) {
    const before = JSON.stringify(protectedRefs);
    for (const job of jobs) if (protectedRefs["video-jobs"].includes(job.id) || !candidate["video-jobs"].includes(job.id)) merge(protectedRefs, jobReferences(job));
    changed = before !== JSON.stringify(protectedRefs);
  }
  for (const job of jobs) if (candidate["video-jobs"].includes(job.id)) {
    merge(candidate, jobReferences(job));
    if (workerRunning(job)) throw new Error("项目仍有渲染任务在运行，请等待任务结束后再删除。");
  }
  // Preflight the entire removal plan before the first deletion. Fail closed on unexpected directories or links.
  const files: string[] = [], directories: string[] = [], images: string[] = [];
  for (const kind of kinds) for (const id of candidate[kind]) {
    if (protectedRefs[kind].includes(id)) continue;
    if (kind === "assets") {
      await checked("image-tasks", id);
      for (const name of await names(await checked("asset-variants"))) if (name.startsWith(`${id}.`)) {
        const variantFile = await checked("asset-variants", name);
        if (!(await lstat(variantFile)).isFile()) throw new Error("素材文件类型异常，已停止删除。");
      }
      images.push(id);
    }
    for (const name of await names(await checked(kind))) if (name.startsWith(`${id}.`)) {
      const file = await checked(kind, name);
      if (!(await lstat(file)).isFile()) throw new Error("素材文件类型异常，已停止删除。");
      if (kind !== "assets") files.push(file);
    }
    if (kind === "video-jobs") {
      const directory = await checked("render", id);
      const inspect = async (dir: string): Promise<void> => { for (const name of await names(dir)) { const child = await checked(path.relative(workspaceRoot(), path.join(dir, name))); if ((await lstat(child)).isDirectory()) await inspect(child); } };
      await inspect(directory); directories.push(directory);
    }
  }
  // Keep a retryable plan even if a file deletion fails halfway through.
  const target = await checked("project-media", `${project.id}.json`);
  if (kinds.some(kind => candidate[kind].length)) {
    await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, JSON.stringify(candidate));
  }
  for (const file of files) await rm(file, { force: true });
  for (const id of images) await withImageAssetMutation(id, async () => {
    // Revoke before deleting: a download started earlier cannot repopulate the cache afterwards.
    await rm(await checked("image-tasks", id), { force: true });
    for (const name of await names(await checked("assets"))) if (name.startsWith(`${id}.`)) await rm(await checked("assets", name), { force: true });
    for (const name of await names(await checked("asset-variants"))) if (name.startsWith(`${id}.`)) await rm(await checked("asset-variants", name), { force: true });
  });
  for (const directory of directories) await rm(directory, { recursive: true, force: true });
}
export async function forgetProjectMedia(id: string) {
  try { await unlink(await checked("project-media", `${id}.json`)); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
}
