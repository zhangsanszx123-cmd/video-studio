// Shared by Next route handlers and standalone render scripts, so no "server-only" import here.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { workspaceRoot } from "./studio-data";
import { IMAGE_DOWNLOAD_MS, IMAGE_PROVIDER_QUERY_MS } from "./image-timeouts";
import { withLock } from "./lock";
import type { ImageVariant } from "./image-variant";
import { queryGrsaiImage } from "./grsai";

const execute = promisify(execFile);

export function withImageAssetMutation<T>(id: string, run: () => Promise<T>) {
  return withLock(`image-asset:${workspaceRoot()}:${validTaskId(id)}`, run);
}

export const assetDirectory = () => path.join(workspaceRoot(), "assets");
export const assetVariantDirectory = () => path.join(workspaceRoot(), "asset-variants");
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const variantSpecs: Record<ImageVariant, { maxSide: number; webpQuality: string; jpegQuality: string }> = {
  thumb: { maxSide: 640, webpQuality: "78", jpegQuality: "5" },
  preview: { maxSide: 1280, webpQuality: "82", jpegQuality: "4" },
};
const extensions: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export const assetTypes: Record<string, string> = Object.fromEntries(Object.entries(extensions).map(([type, ext]) => [ext, type]));

export function validTaskId(taskId: string) {
  if (!/^[a-zA-Z0-9_-]{1,200}$/.test(taskId)) throw new Error("图片任务 ID 无效。");
  return taskId;
}

export async function findImageAsset(taskId: string) {
  validTaskId(taskId);
  const files = await readdir(assetDirectory()).catch(() => [] as string[]);
  const name = files.find(f => f.startsWith(`${taskId}.`) && f.slice(taskId.length + 1) in assetTypes);
  return name ? path.join(assetDirectory(), name) : undefined;
}

/** Domains ToAPIs serves finished images from (files.toapis.xyz since late 2026). */
const IMAGE_HOSTS = ["toapis.cn", "toapis.com", "toapis.xyz"];

export function allowedImageUrl(raw: string, taskId?: string) {
  const url = new URL(raw);
  const hosts = taskId?.startsWith("grsai_") ? ["aitohumanize.com"] : IMAGE_HOSTS;
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || !hosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) throw new Error("分镜图地址不是允许的素材域名。");
  return url;
}

/** Downloads a provider image once; signed provider URLs expire, local copies do not. */
export async function cacheImageAsset(taskId: string, remoteUrl: string) {
  const existing = await findImageAsset(taskId);
  if (existing) return existing;
  const image = await fetch(allowedImageUrl(remoteUrl, taskId), { signal: AbortSignal.timeout(IMAGE_DOWNLOAD_MS), redirect: "error" });
  const type = image.headers.get("content-type")?.split(";")[0].trim() || "";
  if (!image.ok || !(type in extensions)) throw new Error("下载分镜图失败。");
  if (Number(image.headers.get("content-length")) > MAX_IMAGE_BYTES) throw new Error("分镜图不能超过20MB。");
  const reader = image.body!.getReader();
  const pieces: Buffer[] = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) { await reader.cancel(); throw new Error("分镜图不能超过20MB。"); }
    pieces.push(Buffer.from(value));
  }
  return withImageAssetMutation(taskId, async () => {
    // Deletion can revoke this task while the provider download is in flight.
    await access(imageTaskMarker(taskId)).catch(() => { throw new Error("图片所属项目已删除，已停止下载。"); });
    await mkdir(assetDirectory(), { recursive: true });
    const target = path.join(assetDirectory(), `${taskId}.${extensions[type]}`);
    await writeFile(`${target}.tmp`, Buffer.concat(pieces));
    await rename(`${target}.tmp`, target);
    return target;
  });
}

type ProviderTask = { status?: string; progress?: number; result?: { data?: { url?: string }[] } };
function imageTaskMarker(taskId: string) {
  return path.join(workspaceRoot(), "image-tasks", validTaskId(taskId));
}

export async function rememberImageTask(taskId: string) {
  await mkdir(path.join(workspaceRoot(), "image-tasks"), { recursive: true });
  await writeFile(imageTaskMarker(taskId), "", { flag: "wx" }).catch(error => { if (error.code !== "EEXIST") throw error; });
}

export async function queryImageTask(taskId: string): Promise<ProviderTask> {
  await access(imageTaskMarker(taskId)).catch(() => { throw new Error("图片任务不存在，请重新生成。"); });
  if (taskId.startsWith("flowpilot_")) throw new Error("本机生图服务已停用；已保存的图片仍可使用，未完成任务请先核查原服务记录。");
  if (taskId.startsWith("grsai_")) {
    const saved = await readFile(imageTaskMarker(taskId), "utf8");
    if (saved) return JSON.parse(saved) as ProviderTask;
    const task = await queryGrsaiImage(taskId);
    if (task.status === "completed") {
      allowedImageUrl(task.result!.data[0].url, taskId);
      await withImageAssetMutation(taskId, async () => {
        await access(imageTaskMarker(taskId));
        const temp = `${imageTaskMarker(taskId)}.tmp`;
        await writeFile(temp, JSON.stringify(task));
        await rename(temp, imageTaskMarker(taskId));
      });
    }
    return task;
  }
  const key = process.env.TOAPIS_API_KEY?.trim();
  if (!key) throw new Error(process.env.YINGKE_LOCAL_MODE === "1" ? "请在“API 配置”中填写 TOAPIS_API_KEY" : "请在 .env.local 中配置 TOAPIS_API_KEY");
  const base = (process.env.TOAPIS_BASE_URL || "https://toapis.cn/v1").replace(/\/$/, "");
  const response = await fetch(`${base}/images/generations/${encodeURIComponent(validTaskId(taskId))}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(IMAGE_PROVIDER_QUERY_MS) });
  if (!response.ok) throw new Error(`图片任务查询失败（HTTP ${response.status}），请稍后重试。`);
  return response.json();
}

/** Returns a local file for a completed image task, downloading it on first use. */
export async function ensureImageAsset(taskId: string) {
  const existing = await findImageAsset(taskId);
  if (existing) return existing;
  const task = await queryImageTask(taskId);
  const url = task.result?.data?.[0]?.url;
  if (task.status !== "completed" || typeof url !== "string") throw new Error("分镜图还未生成完成。");
  return cacheImageAsset(taskId, url);
}

export async function readImageAsset(taskId: string) {
  const file = await ensureImageAsset(taskId);
  return { file, type: assetTypes[path.extname(file).slice(1)], data: await readFile(/*turbopackIgnore: true*/ file) };
}

async function cachedVariant(taskId: string, variant: ImageVariant, sourceMtimeMs: number) {
  const dir = assetVariantDirectory();
  for (const [ext, type] of [["webp", "image/webp"], ["jpg", "image/jpeg"]] as const) {
    const candidate = path.join(dir, `${taskId}.${variant}.${ext}`);
    const info = await stat(candidate).catch(() => null);
    if (info?.isFile() && info.size > 0 && info.mtimeMs >= sourceMtimeMs) return { file: candidate, type };
  }
  return undefined;
}

async function encodeVariant(sourceFile: string, targetFile: string, variant: ImageVariant, format: "webp" | "jpg") {
  const spec = variantSpecs[variant];
  const scale = `scale='min(${spec.maxSide},iw)':'min(${spec.maxSide},ih)':force_original_aspect_ratio=decrease`;
  const tempFile = `${targetFile}.${randomUUID()}.tmp`;
  const args = format === "webp"
    ? ["-y", "-v", "error", "-i", sourceFile, "-vf", scale, "-frames:v", "1", "-c:v", "libwebp", "-quality", spec.webpQuality, "-f", "webp", tempFile]
    : ["-y", "-v", "error", "-i", sourceFile, "-vf", scale, "-frames:v", "1", "-c:v", "mjpeg", "-q:v", spec.jpegQuality, "-f", "image2", tempFile];
  try {
    await execute(process.env.FFMPEG_PATH || "ffmpeg", args, { windowsHide: true, timeout: 30_000 });
    const info = await stat(tempFile);
    if (!info.isFile() || info.size <= 0) throw new Error("Empty image variant");
    await rename(tempFile, targetFile);
  } catch (error) {
    await rm(tempFile, { force: true }).catch(() => {});
    throw error;
  }
}

/** Returns a cached WebP/JPEG downscaled variant on demand, falling back to the original file if transcoding is unavailable. */
export async function resolveImageVariant(taskId: string, sourceFile: string, variant?: ImageVariant): Promise<{ file: string; type: string }> {
  const original = { file: sourceFile, type: assetTypes[path.extname(sourceFile).slice(1)] || "application/octet-stream" };
  if (!variant) return original;
  validTaskId(taskId);
  const sourceStat = await stat(sourceFile);
  const hit = await cachedVariant(taskId, variant, sourceStat.mtimeMs);
  if (hit) return hit;
  return withLock(`image-variant:${workspaceRoot()}:${taskId}:${variant}`, async () => {
    const retryHit = await cachedVariant(taskId, variant, sourceStat.mtimeMs);
    if (retryHit) return retryHit;
    await mkdir(assetVariantDirectory(), { recursive: true });
    const webpTarget = path.join(assetVariantDirectory(), `${taskId}.${variant}.webp`);
    try {
      await encodeVariant(sourceFile, webpTarget, variant, "webp");
      return { file: webpTarget, type: "image/webp" };
    } catch {
      const jpgTarget = path.join(assetVariantDirectory(), `${taskId}.${variant}.jpg`);
      try {
        await encodeVariant(sourceFile, jpgTarget, variant, "jpg");
        return { file: jpgTarget, type: "image/jpeg" };
      } catch {
        return original;
      }
    }
  });
}

export async function resolveImageAsset(taskId: string, variant?: ImageVariant) {
  const source = await ensureImageAsset(taskId);
  return resolveImageVariant(taskId, source, variant);
}
