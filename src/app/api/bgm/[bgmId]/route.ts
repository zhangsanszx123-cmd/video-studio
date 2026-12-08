import { studioRoute } from "@/lib/session";
import { readFile } from "node:fs/promises";
import { bgmPath, findBgm } from "@/lib/bgm";
import { rangeResponse } from "@/lib/http-range";
import { defaultBgm } from "@/lib/bgm-preset";
export const runtime = "nodejs";

export const GET = studioRoute(async function GET(request: Request, context: { params: Promise<{ bgmId: string }> }) {
  try {
    const id = (await context.params).bgmId;
    if (new URL(request.url).searchParams.get("format") === "json") {
      if (id === defaultBgm.id) return Response.json({ id, name: defaultBgm.name });
      return new Response(await readFile(bgmPath(id, "json"), "utf8"), { headers: { "Content-Type": "application/json" } });
    }
    const { file, type } = await findBgm(id);
    return rangeResponse(request, await readFile(/*turbopackIgnore: true*/ file), { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" });
  } catch { return Response.json({ error: "背景音乐不存在，请重新上传。" }, { status: 404 }); }
});
