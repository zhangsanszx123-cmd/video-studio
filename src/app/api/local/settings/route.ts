import { localAuthorized, localMode, localSettingsSummary, saveLocalSettings } from "@/lib/local-settings";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  if (!localAuthorized(request)) return Response.json({ error: "请从桌面快捷方式打开本地映刻。" }, { status: localMode() ? 403 : 404, headers });
  return Response.json(await localSettingsSummary(), { headers });
}
export async function POST(request: Request) {
  if (!localAuthorized(request)) return Response.json({ error: "无权修改本地配置。" }, { status: localMode() ? 403 : 404, headers });
  try {
    const body = await request.text();
    if (body.length > 12_000) throw new Error("配置内容过长。");
    return Response.json(await saveLocalSettings(JSON.parse(body)), { headers });
  } catch { return Response.json({ error: "保存失败，请检查 API 地址、输入长度和本地数据目录权限。" }, { status: 400, headers }); }
}
