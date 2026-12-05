import { getDouyinTrends } from "@/lib/douyin-trends";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getDouyinTrends(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "热榜加载失败，请稍后重试。" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
