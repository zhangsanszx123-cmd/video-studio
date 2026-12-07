import { PublicProjectNotFound } from "@/lib/public-projects";
import { publicWorkbenchData } from "@/lib/public-workbench";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ projectId: string; kind: string }> }) {
  try {
    const { projectId, kind } = await context.params;
    return Response.json(await publicWorkbenchData(projectId, kind), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (!(error instanceof PublicProjectNotFound)) console.error("Public workbench read failed", error);
    return Response.json({ error: error instanceof PublicProjectNotFound ? "公开项目不存在或已取消公开。" : "读取公开项目失败，请稍后重试。" }, { status: error instanceof PublicProjectNotFound ? 404 : 500, headers: { "Cache-Control": "no-store" } });
  }
}
