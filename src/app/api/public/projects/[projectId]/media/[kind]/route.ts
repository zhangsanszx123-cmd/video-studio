import { publicProjectMedia } from "@/lib/public-projects";
import { fileRangeResponse } from "@/lib/http-range";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ projectId: string; kind: string }> }) {
  try {
    const { projectId, kind } = await context.params;
    const query = new URL(request.url).searchParams;
    const shot = Number(query.get("shot"));
    const resolved = kind === "video" && query.get("type") === "cover" ? "final-cover" : kind === "video" && query.get("type") === "srt" ? "srt" : kind;
    const media = await publicProjectMedia(projectId, resolved, Number.isSafeInteger(shot) && shot > 0 ? shot : undefined, query.get("slot") ?? undefined);
    return await fileRangeResponse(request, media.file, { "Content-Type": media.type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  } catch { return new Response("公开素材不存在或项目已取消公开", { status: 404, headers: { "Cache-Control": "no-store" } }); }
}
