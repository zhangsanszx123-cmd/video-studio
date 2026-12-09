import { localAuthorized, localMode, localSettingsSummary } from "@/lib/local-settings";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (!localAuthorized(request, true)) return new Response("Not found", { status: localMode() ? 403 : 404 });
  const page = new URL(request.url).searchParams.get("page");
  let target = "/local/settings";
  if (page === "help") target = "/help";
  if (page === "projects") target = "/projects";
  if (page === "home") {
    const { configured } = await localSettingsSummary();
    if (configured.TOAPIS_API_KEY && configured.VOLCENGINE_TTS_API_KEY) target = "/";
  }
  return new Response(null, { status: 302, headers: { Location: target, "Set-Cookie": `yingke_local=${process.env.YINGKE_LOCAL_TOKEN}; HttpOnly; SameSite=Strict; Path=/`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
