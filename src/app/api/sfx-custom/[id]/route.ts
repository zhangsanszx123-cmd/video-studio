import { studioRoute } from "@/lib/session";
import { readFile } from "node:fs/promises";
import { rangeResponse } from "@/lib/http-range";
import { findSfxCustom, sfxCustomPath } from "@/lib/sfx-custom";
export const runtime = "nodejs";

export const GET = studioRoute(async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = (await context.params).id;
    if (new URL(request.url).searchParams.get("format") === "json") return new Response(await readFile(sfxCustomPath(id, "json"), "utf8"), { headers: { "Content-Type": "application/json" } });
    const { file, type } = await findSfxCustom(id);
    return rangeResponse(request, await readFile(/*turbopackIgnore: true*/ file), { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" });
  } catch { return Response.json({ error: "自定义音效不存在，请重新上传。" }, { status: 404 }); }
});
