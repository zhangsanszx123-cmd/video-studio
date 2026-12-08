import { studioRoute } from "@/lib/session";
import { genres, platforms, type Genre, type Platform } from "@/lib/contracts";
import { errorResponse, providerFetch, textProvider, validText } from "@/lib/providers";
import { isStoryboardModel } from "@/lib/storyboard-models";
import { normalizePublishCopy, publishCopyMessages } from "@/lib/publish-copy";
import { parseModelJson } from "@/lib/storyboard";
export const runtime = "nodejs";

export const POST = studioRoute(async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = validText(body.text);
    const platform: Platform = platforms.includes(body.platform) ? body.platform : "抖音";
    const genre: Genre = genres.includes(body.genre) ? body.genre : "知识";
    const str = (v: unknown) => typeof v === "string" ? v.slice(0, 100) : "";
    if (body.storyboardModel !== undefined && !isStoryboardModel(body.storyboardModel)) throw new Error("请选择支持的文本模型。");
    const provider = textProvider(body.storyboardModel ?? process.env.TOAPIS_TEXT_MODEL ?? "deepseek-v4-pro");
    const response = await providerFetch(provider.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${provider.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: provider.model, stream: false, messages: publishCopyMessages({ text, title: str(body.title), hook: str(body.hook), platform, genre }) }),
    }, 120_000);
    const content = (await response.json()).choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("文本接口返回格式不匹配，请重试。");
    const copy = normalizePublishCopy(parseModelJson(content));
    if (!copy.titles.length) throw new Error("没有生成可用的标题，请重试。");
    return Response.json(copy, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
});
