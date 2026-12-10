import "server-only";
import { createHash } from "node:crypto";
import path from "node:path";
import { mkdir, stat } from "node:fs/promises";
import type { Page, chromium as Chromium } from "playwright-core";
import { findImageAsset } from "./assets";
import { attachDouyinVideo, douyinUploadUrl, fillDouyinCopy, selectDouyinAiDeclaration, waitForDouyinPublication } from "./douyin-browser";
import { douyinCoverRatios, fillDouyinCovers, type DouyinCovers } from "./douyin-covers";
import { localMode } from "./local-settings";
import { getProject } from "./project-store";
import { workspaceRoot } from "./studio-data";
import { jobPath, readJob } from "./video-jobs";

type Status = "opening" | "waiting" | "uploading" | "covers" | "review" | "cover_manual" | "manual" | "published" | "closed" | "failed";
type Task = { projectId: string; jobId: string; workspace: string; status: Status; page?: Page; active: boolean };
const globals = globalThis as typeof globalThis & { douyinTask?: Task };

export const douyinAvailable = () => process.platform === "win32" && localMode() && !!process.env.YINGKE_LOCAL_HOME;

export function douyinTaskFor(projectId: string) {
  const task = globals.douyinTask;
  if (!task || task.projectId !== projectId || task.workspace !== workspaceRoot()) return null;
  return { jobId: task.jobId, status: task.status, active: task.active };
}

export async function douyinUploadSource(projectId: string, jobId: string) {
  const project = await getProject(projectId);
  const render = readJob(jobId);
  if ((project.config.platform || "抖音") !== "抖音" || project.finalVideoId !== jobId || render.id !== jobId ||
    render.projectId !== projectId || render.kind !== "final" || render.status !== "completed") {
    throw new Error("成片不可用");
  }
  const file = jobPath(jobId, "mp4");
  const media = await stat(file);
  if (!media.isFile() || !media.size) throw new Error("成片不可用");
  const copy = project.publish;
  const covers: DouyinCovers = {};
  const coverJobId = project.covers?.jobId;
  let coverJob;
  try { if (coverJobId) coverJob = readJob(coverJobId); } catch { /* Older projects may no longer have the cover render. */ }
  for (const ratio of douyinCoverRatios) {
    const task = project.covers?.tasks?.[ratio];
    if (task) {
      covers[ratio] = await findImageAsset(task).catch(() => undefined);
    } else if (coverJobId && coverJob?.id === coverJobId && coverJob.projectId === projectId && coverJob.kind === "covers" && coverJob.status === "completed") {
      const legacyCover = jobPath(coverJobId, `cover-${ratio.replace(":", "x")}.png`);
      const info = await stat(legacyCover).catch(() => undefined);
      if (info?.isFile() && info.size) covers[ratio] = legacyCover;
    }
  }
  return {
    file, title: copy?.titles[copy.selected ?? 0]?.trim() || project.meta.title.trim() || project.name,
    description: copy?.description ?? "", hashtags: copy?.hashtags ?? [], covers,
  };
}

async function run(task: Task, source: Awaited<ReturnType<typeof douyinUploadSource>>, home: string) {
  try {
    const profileId = createHash("sha256").update(task.workspace).digest("hex");
    const profile = path.join(home, "douyin-browser", profileId);
    await mkdir(profile, { recursive: true });
    // Resolve the Windows package's installed dependency at runtime. A bundled
    // external import generates a .next junction to the build machine's dependency,
    // while webpack rewrites static createRequire() calls to undefined.
    const { createRequire } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "node:module");
    const requireLocal = createRequire(path.join(/* webpackIgnore: true */ /* turbopackIgnore: true */ process.cwd(), "package.json"));
    const { chromium }: { chromium: typeof Chromium } = requireLocal("playwright-core");
    const context = await chromium.launchPersistentContext(profile, { channel: "chrome", headless: false, timeout: 20_000, viewport: null });
    context.on("close", () => {
      task.active = false;
      task.page = undefined;
      if (task.status !== "published") task.status = "closed";
    });
    const page = context.pages()[0] ?? await context.newPage();
    task.page = page;
    page.once("close", () => { void context.close().catch(() => {}); });
    page.setDefaultTimeout(8_000);
    await page.goto(douyinUploadUrl, { waitUntil: "domcontentloaded", timeout: 25_000 });
    task.status = "waiting";
    // Allow the creator center to return to the upload form after the user logs in.
    await attachDouyinVideo(page, source.file, () => { task.status = "uploading"; });
    // An editor change affecting the description should not interrupt cover uploads.
    const copyReady = await fillDouyinCopy(page, source).then(() => true).catch(() => false);
    if (douyinCoverRatios.some(ratio => source.covers[ratio])) {
      task.status = "covers";
      await fillDouyinCovers(page, source.covers);
    }
    // Cover dialogs can rerender and reset publish settings, so apply the AI
    // declaration last and verify it before handing the page to the user.
    const declarationReady = await selectDouyinAiDeclaration(page).then(() => true).catch(() => false);
    task.status = copyReady && declarationReady ? "review" : "manual";
  } catch {
    if (!task.active) return;
    if (!task.page) {
      task.status = "failed";
      task.active = false;
      return;
    }
    task.status = task.status === "covers" ? "cover_manual" : "manual";
  }
  const page = task.page;
  if (page) {
    await waitForDouyinPublication(page).then(() => { task.status = "published"; }).catch(() => {});
  }
}

export async function startDouyinTask(projectId: string, jobId: string) {
  const existing = globals.douyinTask;
  const sameExport = existing?.workspace === workspaceRoot() && existing.projectId === projectId && existing.jobId === jobId;
  if (existing?.active) {
    if (!sameExport) return null;
    await existing.page?.bringToFront().catch(() => {});
    return douyinTaskFor(projectId);
  }
  if (sameExport && existing.status === "published") return douyinTaskFor(projectId);
  const home = process.env.YINGKE_LOCAL_HOME;
  if (!home) return null;
  // Reserve before any I/O so concurrent starts cannot launch a second browser.
  const task: Task = { projectId, jobId, workspace: workspaceRoot(), status: "opening", active: true };
  globals.douyinTask = task;
  let source;
  try { source = await douyinUploadSource(projectId, jobId); }
  catch (error) {
    globals.douyinTask = existing;
    throw error;
  }
  void run(task, source, home);
  return douyinTaskFor(projectId);
}
