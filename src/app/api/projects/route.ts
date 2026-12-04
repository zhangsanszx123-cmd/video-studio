import { studioRoute } from "@/lib/session";
import { createProject,listProjects } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
export const runtime="nodejs";
export const GET = studioRoute(async function GET(){return Response.json({projects:await listProjects()});});
export const POST = studioRoute(async function POST(request:Request){try{return Response.json(await createProject(await request.json()),{status:201});}catch(e){return errorResponse(e);}});
