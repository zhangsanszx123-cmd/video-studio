import { studioRoute } from "@/lib/session";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { bgmDirectory, bgmPath, bgmTypes, MAX_BGM_BYTES } from "@/lib/bgm";
import { errorResponse } from "@/lib/providers";
export const runtime = "nodejs";

export const POST = studioRoute(async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > MAX_BGM_BYTES + 1024 * 1024) throw new Error("背景音乐不能超过30MB。");
    const file = (await request.formData()).get("file");
    if (!(file instanceof File) || !file.size) throw new Error("请选择音乐文件。");
    if (file.size > MAX_BGM_BYTES) throw new Error("背景音乐不能超过30MB。");
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    if (!(extension in bgmTypes)) throw new Error("仅支持 MP3、M4A、WAV、AAC、OGG 格式。");
    const id = randomUUID(), name = file.name.slice(0, 120);
    await mkdir(bgmDirectory(), { recursive: true });
    await writeFile(bgmPath(id, extension), new Uint8Array(await file.arrayBuffer()));
    await writeFile(bgmPath(id, "json"), JSON.stringify({ name, extension, size: file.size }));
    return Response.json({ id, name }, { status: 201 });
  } catch (error) { return errorResponse(error); }
});
