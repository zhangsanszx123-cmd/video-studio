import { publicProjectMedia } from "@/lib/public-projects";
import { fileRangeResponse } from "@/lib/http-range";
import { parseImageVariant } from "@/lib/image-variant";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ projectId: string; kind: string }> }) {
  try {
    const { projectId, kind } = await context.params;
    const query = new URL(request.url).searchParams;
    const shot = Number(query.get("shot"));
    const resolved = kind === "video" && query.get("type") === "cover" ? "final-cover" : kind === "video" && query.get("type") === "srt" ? "srt" : kind;
    const variant = resolved === "image" || resolved === "cover-3x4" || resolved === "cover-4x3" ? parseImageVariant(query.get("variant")) : undefined;
    const media = await publicProjectMedia(projectId, resolved, Number.isSafeInteger(shot) && shot > 0 ? shot : undefined, query.get("slot") ?? undefined, variant);
    return await fileRangeResponse(request, media.file, { "Content-Type": media.type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" }, { etagTag: variant || resolved });
  } catch { return new Response("公开素材不存在或项目已取消公开", { status: 404, headers: { "Cache-Control": "no-store" } }); }
}
