import { studioRoute } from "@/lib/session";
import { resolveImageAsset } from "@/lib/assets";
import { parseImageVariant } from "@/lib/image-variant";
import { fileRangeResponse } from "@/lib/http-range";
export const runtime = "nodejs";

export const GET = studioRoute(async function GET(request: Request, context: { params: Promise<{ taskId: string }> }) {
  try {
    const variant = parseImageVariant(new URL(request.url).searchParams.get("variant"));
    const { file, type } = await resolveImageAsset((await context.params).taskId, variant);
    return await fileRangeResponse(request, file, { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" }, { etagTag: variant || "orig" });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "读取图片失败。" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
});
