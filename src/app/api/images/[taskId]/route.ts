import { studioRoute } from "@/lib/session";
import { errorResponse } from "@/lib/providers";
import { cacheImageAsset, findImageAsset, queryImageTask, validTaskId } from "@/lib/assets";
export const runtime = "nodejs";

export const GET = studioRoute(async function GET(_request: Request, context: { params: Promise<{ taskId: string }> }) {
  try {
    const taskId = validTaskId((await context.params).taskId);
    const local = `/api/assets/${encodeURIComponent(taskId)}`;
    if (await findImageAsset(taskId)) return Response.json({ id: taskId, status: "completed", progress: 100, url: local }, { headers: { "Cache-Control": "no-store" } });
    const data = await queryImageTask(taskId);
    const rawUrl = data.result?.data?.[0]?.url;
    let url: string | undefined;
    if (data.status === "completed" && typeof rawUrl === "string") { await cacheImageAsset(taskId, rawUrl); url = local; }
    return Response.json({ id: taskId, status: data.status, progress: data.progress ?? 0, url,
      error: data.status === "failed" ? "图片生成失败，请检查服务商任务记录后重试。" : undefined,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
});
