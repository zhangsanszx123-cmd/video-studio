import { readdir } from "node:fs/promises";
import path from "node:path";
import { workspaceRoot } from "./studio-data";
import { isProjectId } from "./projects";

export const sfxCustomDirectory = () => path.join(workspaceRoot(), "sfx-custom");
export const sfxCustomTypes: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg" };
export const MAX_SFX_BYTES = 1024 * 1024;
export const MAX_SFX_SECONDS = 3;

export function sfxCustomPath(id: string, extension: string) {
  if (!isProjectId(id) || !(extension in sfxCustomTypes || extension === "json")) throw new Error("音效 ID 无效。");
  return path.join(sfxCustomDirectory(), `${id}.${extension}`);
}
export async function findSfxCustom(id: string) {
  if (!isProjectId(id)) throw new Error("音效 ID 无效。");
  const files = await readdir(sfxCustomDirectory()).catch(() => [] as string[]);
  const name = files.find(f => f.startsWith(`${id}.`) && f.slice(id.length + 1) in sfxCustomTypes);
  if (!name) throw new Error("自定义音效不存在，请重新上传。");
  const extension = name.slice(id.length + 1);
  return { file: path.join(sfxCustomDirectory(), name), extension, type: sfxCustomTypes[extension] };
}
