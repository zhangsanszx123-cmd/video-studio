import { studioRoute } from "@/lib/session";
import { readImageAsset } from "@/lib/assets";
export const runtime = "nodejs";

export const GET = studioRoute(async function GET(_request: Request, context: { params: Promise<{ taskId: string }> }) {
  try {
    const { data, type } = await readImageAsset((await context.params).taskId);
    return new Response(new Uint8Array(data), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "读取图片失败。" }, { status: 404 });
  }
});
