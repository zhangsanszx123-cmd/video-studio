import { studioRoute } from "@/lib/session";
import { ConflictError,deleteProject,discardEmptyProject,getProject,updateProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
export const runtime="nodejs";
type Context={params:Promise<{projectId:string}>};
export const GET = studioRoute(async function GET(_request:Request,context:Context){try{return Response.json(await getProject((await context.params).projectId),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"项目不存在，请返回项目列表。"},{status:404});}});
export const PATCH = studioRoute(async function PATCH(request:Request,context:Context){try{return Response.json(await updateProject((await context.params).projectId,await request.json()));}catch(e){return e instanceof ConflictError?Response.json({error:e.message,conflict:true},{status:409}):errorResponse(e);}});
/** Permanently deletes a project; `?discard=1` only drops it if it is still untouched. */
export const DELETE = studioRoute(async function DELETE(request:Request,context:Context){
  try{
    const id=(await context.params).projectId;
    if(new URL(request.url).searchParams.get("discard")==="1"){if(!(await discardEmptyProject(id)))return Response.json({error:"项目已有内容，不能直接丢弃。"},{status:409});}
    else await deleteProject(id);
    return new Response(null,{status:204});
  }catch(error){
    if((error as NodeJS.ErrnoException).code==="ENOENT")return Response.json({error:"项目不存在或已删除。"},{status:404});
    return Response.json({error:error instanceof Error?error.message:"删除清理失败，请重试。"},{status:409});
  }
});
