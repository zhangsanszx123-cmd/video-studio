import { studioRoute } from "@/lib/session";
import { readFile } from "node:fs/promises";
import { fileRangeResponse } from "@/lib/http-range";
import { jobPath, readJob } from "@/lib/video-jobs";
export const runtime = "nodejs";
export const GET = studioRoute(async function GET(request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const id = (await context.params).jobId;
    const job = readJob(id);
    if (job.status !== "completed") return new Response("视频尚未完成", { status: 409 });
    const type = new URL(request.url).searchParams.get("type");
    if (type === "cover" && job.hasCover) return new Response(new Uint8Array(await readFile(jobPath(id, "png"))), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600", "Content-Disposition": 'inline; filename="cover.png"' } });
    if (job.kind === "covers" && (type === "cover-3x4" || type === "cover-4x3")) return new Response(new Uint8Array(await readFile(jobPath(id, `${type}.png`))), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600", "Content-Disposition": `attachment; filename="${type === "cover-3x4" ? "douyin-cover-3x4" : "douyin-cover-4x3"}.png"` } });
    if (type === "srt" && job.kind === "final") return new Response(await readFile(jobPath(id, "srt"), "utf8"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": 'attachment; filename="subtitles.srt"' } });
    const name = job.kind === "final" || job.motion === "merge" ? "full-video" : `shot-${job.shotId}`;
    return await fileRangeResponse(request, jobPath(id, "mp4"), { "Content-Type": "video/mp4", "Cache-Control": "private, max-age=3600", "Content-Disposition": `inline; filename="${name}.mp4"` });
  } catch { return new Response("视频文件不存在", { status: 404 }); }
});
