import { studioRoute } from "@/lib/session";
import { isVideoJobActive, readJob } from "@/lib/video-jobs";
export const runtime = "nodejs";
export const GET = studioRoute(async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const job = readJob((await context.params).jobId);
    if ((job.status === "queued" || job.status === "rendering") && !isVideoJobActive(job)) {
      job.status = "failed";
      job.stage = "渲染进程已中断，可以用现有素材重新生成。";
    }
    return Response.json({ ...job, url: job.status === "completed" ? `/api/videos/${job.id}/file` : undefined }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ error: "未找到视频任务，请重新生成。" }, { status: 404 }); }
});
