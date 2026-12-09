import { douyinAvailable, douyinTaskFor, startDouyinTask } from "@/lib/douyin-publish";
import { localAuthorized } from "@/lib/local-settings";
import { isProjectId } from "@/lib/projects";
import { studioRoute } from "@/lib/session";

export const runtime = "nodejs";

const getTask = studioRoute(async (request: Request) => {
  const projectId = new URL(request.url).searchParams.get("projectId") ?? "";
  if (!isProjectId(projectId)) return Response.json({ error: "项目无效。" }, { status: 400 });
  return Response.json({ task: douyinTaskFor(projectId) });
});

const startTask = studioRoute(async (request: Request) => {
  const input = await request.json().catch(() => null);
  const { projectId, jobId } = input ?? {};
  if (typeof projectId !== "string" || !isProjectId(projectId) || typeof jobId !== "string" || !isProjectId(jobId)) {
    return Response.json({ error: "请选择已导出的成片。" }, { status: 400 });
  }
  try {
    const task = await startDouyinTask(projectId, jobId);
    if (!task) return Response.json({ error: "另一个导出版本正在抖音窗口中处理，请先处理完并关闭该窗口。" }, { status: 409 });
    return Response.json({ task }, { status: task.active ? 202 : 200 });
  } catch {
    return Response.json({ error: "找不到本项目可发布的成片，请先完成导出。" }, { status: 409 });
  }
});

function unavailable(request: Request) {
  if (douyinAvailable() && localAuthorized(request)) return undefined;
  return Response.json({ error: "请从 Windows 本地映刻打开发布页。" }, { status: 404, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  return unavailable(request) ?? getTask(request);
}

export async function POST(request: Request) {
  return unavailable(request) ?? startTask(request);
}
