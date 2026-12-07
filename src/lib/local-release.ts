import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
export async function localRelease() {
  try {
    const root = path.resolve(/*turbopackIgnore: true*/ process.env.VIDEO_STUDIO_DOWNLOAD_DIR || ".local/releases");
    const data = JSON.parse(await readFile(/*turbopackIgnore: true*/ path.join(root, "windows.json"), "utf8"));
    if (!/^Yingke-Setup-[\d.]+-win-x64\.exe$/.test(data.file) || !/^[a-f0-9]{64}$/.test(data.sha256) || !/^[\d.]+$/.test(data.version)) return null;
    const file = path.join(/*turbopackIgnore: true*/ root, data.file);
    const info = await stat(/*turbopackIgnore: true*/ file);
    if (!info.isFile() || info.size !== data.bytes) return null;
    return { file, name: data.file as string, version: data.version as string, sha256: data.sha256 as string, bytes: info.size };
  } catch { return null; }
}
