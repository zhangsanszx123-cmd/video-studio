import { providerFetch, requiredEnv, toapisUrl, validText } from "@/lib/providers";
import { genres, platforms, type Genre, type Platform } from "@/lib/contracts";
import { densityChars, parseModelJson, repairNarration, storyboardMessages, validateStoryboard, type Density } from "@/lib/storyboard";
import { styleBrief } from "@/lib/visual-styles";
export const runtime = "nodejs";

type Message = { role: string; content: string };
type Progress = (chars: number, content: string, thinking: number) => void;

/** Streams the completion when the provider supports SSE, reporting progress; falls back to plain JSON. */
async function chat(messages: Message[], onProgress: Progress) {
  const response = await providerFetch(toapisUrl("/chat/completions"), {
    method: "POST",
    headers: { Authorization: `Bearer ${requiredEnv("TOAPIS_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.TOAPIS_TEXT_MODEL || "deepseek-v4-pro", messages, stream: true }),
  }, 240_000);
  if (!response.headers.get("content-type")?.includes("text/event-stream")) {
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("文本接口返回格式不匹配，请核对 ToAPIs 文档。");
    return content;
  }
  const reader = response.body!.getReader(), decoder = new TextDecoder();
  let pending = "", content = "", thinking = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    const lines = pending.split("\n"); pending = lines.pop() || "";
    for (const line of lines) {
      const data = line.replace(/^data:\s*/, "").trim();
      if (!line.startsWith("data:") || !data || data === "[DONE]") continue;
      try { const delta = JSON.parse(data).choices?.[0]?.delta; content += delta?.content || ""; thinking += (delta?.reasoning_content || "").length; } catch {}
    }
    if (Date.now() - last > 500) { onProgress(content.length, content, thinking); last = Date.now(); }
  }
  if (!content) throw new Error("文本接口没有返回内容，请重试。");
  return content;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "请求格式不正确。" }, { status: 400 }); }
  const encoder = new TextEncoder();
  // NDJSON stream: {type:"progress"} lines while the model writes, then one {type:"result"} or {type:"error"}.
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        const text = validText(body.text);
        const density: Density = typeof body.shotDensity === "string" && body.shotDensity in densityChars ? body.shotDensity as Density : "精简";
        const platform: Platform = platforms.includes(body.platform as Platform) ? body.platform as Platform : "抖音";
        const genre: Genre = genres.includes(body.genre as Genre) ? body.genre as Genre : "知识";
        const { messages, targetShots } = storyboardMessages({ text, style: styleBrief(body.style), ratio: body.ratio === "16:9" ? "16:9" : "9:16", pace: body.pace === "标准" ? "标准" : "紧凑", density, platform, genre });
        send({ type: "progress", stage: "导演正在构思镜头", shots: 0, targetShots });
        const history: Message[] = [...messages];
        let problems: string[] = [];
        const started = Date.now();
        // Retry once with feedback, but only when there is time left before the client gives up.
        for (let attempt = 0; attempt < 2 && (attempt === 0 || Date.now() - started < 90_000); attempt++) {
          const content = await chat(history, (chars, partial, thinking) => send({ type: "progress", stage: !chars && thinking ? `导演正在构思（已思考 ${thinking} 字）` : attempt ? "正在按校验意见重写" : "正在写分镜", chars, shots: (partial.match(/"narration"\s*:/g) || []).length, targetShots }));
          let parsed: unknown;
          try { parsed = parseModelJson(content); } catch { problems = ["输出不是合法JSON。"]; }
          if (parsed) {
            const checked = validateStoryboard(parsed, text);
            problems = checked.problems;
            if (problems.length && problems.every(p => /遗漏|重复|改写/.test(p))) {
              // Keep the model's shot structure but re-cut the real source text, instead of paying for another full rewrite.
              const fixed = repairNarration(parsed, text) as { repairedShots?: number[] };
              const repaired = validateStoryboard(fixed, text);
              if (!repaired.problems.length && repaired.result) { send({ type: "result", ...repaired.result, shotDensity: density, targetShots, repairedShots: fixed.repairedShots ?? [] }); controller.close(); return; }
            }
            if (!problems.length && checked.result) { send({ type: "result", ...checked.result, shotDensity: density, targetShots }); controller.close(); return; }
          }
          send({ type: "progress", stage: `校验未通过（${problems.join("；")}），自动重写一次`, shots: 0, targetShots });
          history.push({ role: "assistant", content }, { role: "user", content: `上一次输出不合格：${problems.join("；")}请保留原有的镜头结构和画面设计，只修正这些问题：narration 必须逐字取自原文、按顺序完整覆盖、不重复不改写。重新输出完整JSON。` });
        }
        throw new Error(`分镜未通过校验（${problems.join("；")}），请重试。`);
      } catch (error) {
        send({ type: "error", error: error instanceof Error ? error.message : "分镜生成失败，请重试。" });
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
