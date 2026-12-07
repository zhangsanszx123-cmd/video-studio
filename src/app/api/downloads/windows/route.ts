import { localRelease } from "@/lib/local-release";
import { fileRangeResponse } from "@/lib/http-range";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const release = await localRelease();
  if (!release) return Response.json({ error: "安装包尚未发布。" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return fileRangeResponse(request, release.file, { "Content-Type": "application/vnd.microsoft.portable-executable", "Content-Disposition": `attachment; filename="${release.name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
}
