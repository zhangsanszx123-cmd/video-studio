import { errorResponse, providerFetch, requiredEnv, toapisUrl, validText } from "@/lib/providers";
import { genres, platforms, type Genre, type Platform } from "@/lib/contracts";
import { densityChars, parseModelJson, storyboardMessages, validateStoryboard, type Density } from "@/lib/storyboard";
import { styleDescription } from "@/lib/visual-styles";
export const runtime = "nodejs";

type Message = { role: string; content: string };
async function chat(messages: Message[]) {
  const response = await providerFetch(toapisUrl("/chat/completions"), {
    method: "POST",
    headers: { Authorization: `Bearer ${requiredEnv("TOAPIS_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.TOAPIS_TEXT_MODEL || "deepseek-v4-pro", messages }),
  }, 240_000);
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("文本接口返回格式不匹配，请核对 ToAPIs 文档。");
  return content;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = validText(body.text);
    const density: Density = body.shotDensity in densityChars ? body.shotDensity : "精简";
    const platform: Platform = platforms.includes(body.platform) ? body.platform : "抖音";
    const genre: Genre = genres.includes(body.genre) ? body.genre : "知识";
    const { messages, targetShots } = storyboardMessages({ text, style: styleDescription(body.style), ratio: body.ratio === "16:9" ? "16:9" : "9:16", pace: body.pace === "标准" ? "标准" : "紧凑", density, platform, genre });
    const history: Message[] = [...messages];
    let problems: string[] = [];
    const started = Date.now();
    // Retry once with feedback, but only when there is time left before the client gives up.
    for (let attempt = 0; attempt < 2 && (attempt === 0 || Date.now() - started < 90_000); attempt++) {
      const content = await chat(history);
      let parsed: unknown;
      try { parsed = parseModelJson(content); } catch { problems = ["输出不是合法JSON。"]; }
      if (parsed) {
        const checked = validateStoryboard(parsed, text);
        problems = checked.problems;
        if (!problems.length && checked.result) return Response.json({ ...checked.result, shotDensity: density, targetShots });
      }
      history.push({ role: "assistant", content }, { role: "user", content: `上一次输出不合格：${problems.join("；")}请严格按规则重新输出完整JSON。` });
    }
    throw new Error(`分镜未通过校验（${problems.join("；")}），请重试。`);
  } catch (error) { return errorResponse(error); }
}
