import { listTrash, restoreProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
export const runtime = "nodejs";
export async function GET() { return Response.json({ projects: await listTrash() }, { headers: { "Cache-Control": "no-store" } }); }
/** Restores a project from the recycle bin: body { id }. */
export async function POST(request: Request) {
  try { const { id } = await request.json(); return Response.json(await restoreProject(String(id))); }
  catch (e) { return errorResponse(e); }
}
