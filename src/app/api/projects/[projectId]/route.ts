import { getProject,updateProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
export const runtime="nodejs";
type Context={params:Promise<{projectId:string}>};
export async function GET(_request:Request,context:Context){try{return Response.json(await getProject((await context.params).projectId),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"项目不存在，请返回项目列表。"},{status:404});}}
export async function PATCH(request:Request,context:Context){try{return Response.json(await updateProject((await context.params).projectId,await request.json()));}catch(e){return errorResponse(e);}}
