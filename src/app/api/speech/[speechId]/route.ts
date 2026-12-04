import { studioRoute } from "@/lib/session";
import { readFile } from "node:fs/promises";
import { rangeResponse } from "@/lib/http-range";
import { speechPath } from "@/lib/speech-assets";
export const GET = studioRoute(async function GET(request: Request, context: {params:Promise<{speechId:string}>}) {
  try {
    const {speechId}=await context.params;
    const mode=new URL(request.url).searchParams.get("format");
    if(mode==="json") return new Response(await readFile(speechPath(speechId,"json"),"utf8"),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
    if(mode==="srt") return new Response(await readFile(speechPath(speechId,"srt")),{headers:{"Content-Type":"text/plain; charset=utf-8","Content-Disposition":'attachment; filename="narration.srt"'}});
    return rangeResponse(request,await readFile(speechPath(speechId,"mp3")),{"Content-Type":"audio/mpeg","Cache-Control":"private, max-age=31536000, immutable","Content-Disposition":'inline; filename="narration.mp3"'});
  } catch {return Response.json({error:"配音文件不存在，请重新生成。"},{status:404});}
});
