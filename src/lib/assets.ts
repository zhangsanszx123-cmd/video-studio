// Shared by Next route handlers and standalone render scripts, so no "server-only" import here.
import { access, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { workspaceRoot } from "./studio-data";
import { IMAGE_DOWNLOAD_MS, IMAGE_PROVIDER_QUERY_MS } from "./image-timeouts";
import { withLock } from "./lock";

export function withImageAssetMutation<T>(id: string, run: () => Promise<T>) {
  return withLock(`image-asset:${workspaceRoot()}:${validTaskId(id)}`, run);
}

export const assetDirectory = () => path.join(workspaceRoot(), "assets");
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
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

export function allowedImageUrl(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || !IMAGE_HOSTS.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) throw new Error("分镜图地址不是允许的素材域名。");
  return url;
}

/** Downloads a provider image once; signed provider URLs expire, local copies do not. */
export async function cacheImageAsset(taskId: string, remoteUrl: string) {
  const existing = await findImageAsset(taskId);
  if (existing) return existing;
  const image = await fetch(allowedImageUrl(remoteUrl), { signal: AbortSignal.timeout(IMAGE_DOWNLOAD_MS), redirect: "error" });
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
  await writeFile(imageTaskMarker(taskId), "");
}

export async function queryImageTask(taskId: string): Promise<ProviderTask> {
  await access(imageTaskMarker(taskId)).catch(() => { throw new Error("图片任务不存在，请重新生成。"); });
  const key = process.env.TOAPIS_API_KEY?.trim();
  if (!key) throw new Error("请在 .env.local 中配置 TOAPIS_API_KEY");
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
