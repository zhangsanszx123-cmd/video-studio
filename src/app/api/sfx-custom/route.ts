import { studioRoute } from "@/lib/session";
import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { probeDuration } from "@/lib/media";
import { errorResponse } from "@/lib/providers";
import { MAX_SFX_BYTES, MAX_SFX_SECONDS, sfxCustomDirectory, sfxCustomPath, sfxCustomTypes } from "@/lib/sfx-custom";
export const runtime = "nodejs";

export const POST = studioRoute(async function POST(request: Request) {
  let created: string[] = [];
  try {
    if (Number(request.headers.get("content-length")) > MAX_SFX_BYTES + 64 * 1024) throw new Error("音效文件不能超过 1MB。");
    const file = (await request.formData()).get("file");
    if (!(file instanceof File) || !file.size) throw new Error("请选择音效文件。");
    if (file.size > MAX_SFX_BYTES) throw new Error("音效文件不能超过 1MB。");
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    if (!(extension in sfxCustomTypes)) throw new Error("仅支持 MP3、M4A、WAV、AAC、OGG 格式。");
    const id = randomUUID(), name = file.name.slice(0, 120), target = sfxCustomPath(id, extension);
    await mkdir(sfxCustomDirectory(), { recursive: true });
    await writeFile(target, new Uint8Array(await file.arrayBuffer())); created = [target];
    // Probing both validates that it really is audio and keeps stings short enough to sit on a cut.
    const duration = await probeDuration(target).catch(() => { throw new Error("无法识别这个音频文件，请换一个。"); });
    if (duration > MAX_SFX_SECONDS) throw new Error(`音效不能超过 ${MAX_SFX_SECONDS} 秒（当前 ${duration.toFixed(1)} 秒）。`);
    const meta = sfxCustomPath(id, "json");
    await writeFile(meta, JSON.stringify({ name, extension, size: file.size, duration })); created.push(meta);
    return Response.json({ id, name, duration }, { status: 201 });
  } catch (error) {
    await Promise.all(created.map(p => rm(p, { force: true })));
    return errorResponse(error);
  }
});
