import { localAuthorized, localMode } from "@/lib/local-settings";
import { activeRenderCount } from "@/lib/video-jobs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (!localAuthorized(request)) return new Response(null, { status: localMode() ? 403 : 404 });
  return Response.json({ app: "yingke-local", pid: process.pid }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  if (!localAuthorized(request)) return new Response(null, { status: localMode() ? 403 : 404 });
  if (activeRenderCount()) return Response.json({ error: "有渲染任务正在进行，请完成后再退出。" }, { status: 409 });
  setTimeout(() => process.kill(process.pid, "SIGTERM"), 500);
  return Response.json({ stopping: true }, { headers: { "Cache-Control": "no-store" } });
}
