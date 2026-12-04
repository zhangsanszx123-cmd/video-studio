import { studioRoute } from "@/lib/session";
import { sfxNames, sfxWav, type SfxName } from "@/lib/sfx";
export const runtime = "nodejs";
export const GET = studioRoute(async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const name = (await context.params).name;
  if (!sfxNames.includes(name as SfxName)) return Response.json({ error: "音效不存在。" }, { status: 404 });
  return new Response(new Uint8Array(sfxWav(name as SfxName)), { headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=31536000, immutable" } });
});
