import { readdir } from "node:fs/promises";
import path from "node:path";
import { workspaceRoot } from "./studio-data";
import { isProjectId } from "./projects";
import { defaultBgm } from "./bgm-preset";

export const bgmDirectory = () => path.join(workspaceRoot(), "bgm");
export const bgmTypes: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg" };
export const MAX_BGM_BYTES = 30 * 1024 * 1024;

export function bgmPath(id: string, extension: string) {
  if (!isProjectId(id) || !(extension in bgmTypes || extension === "json")) throw new Error("背景音乐 ID 无效。");
  return path.join(bgmDirectory(), `${id}.${extension}`);
}
export async function findBgm(id: string) {
  if (id === defaultBgm.id) return { file: path.resolve("public", defaultBgm.file), extension: "mp3", type: bgmTypes.mp3 };
  if (!isProjectId(id)) throw new Error("背景音乐 ID 无效。");
  const files = await readdir(bgmDirectory()).catch(() => [] as string[]);
  const name = files.find(f => f.startsWith(`${id}.`) && f.slice(id.length + 1) in bgmTypes);
  if (!name) throw new Error("背景音乐不存在，请重新上传。");
  const extension = name.slice(id.length + 1);
  return { file: path.join(bgmDirectory(), name), extension, type: bgmTypes[extension] };
}
