import { readJob, writeJob } from "@/lib/video-jobs";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  try {
    const job = readJob((await context.params).jobId);
    if (["queued", "rendering"].includes(job.status) && Date.now() - job.updatedAt > 15 * 60_000) {
      job.status = "failed"; job.stage = "渲染已中断或超时，请重新生成。"; writeJob(job);
    }
    return Response.json({ ...job, url: job.status === "completed" ? `/api/videos/${job.id}/file` : undefined }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ error: "未找到视频任务，请重新生成。" }, { status: 404 }); }
}
