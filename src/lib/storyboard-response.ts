import { providerFetch, textProvider, validText } from "./providers";
import { genres, platforms, type Genre, type Platform } from "./contracts";
import { densityChars, parseModelJson, repairNarration, storyboardMessages, validateStoryboard, type Density } from "./storyboard";
import { STORYBOARD_IDLE_MS, STORYBOARD_TIMEOUT_MS } from "./storyboard-timeout";
import { styleBrief } from "./visual-styles";
import { packLooks, packOf } from "./style-packs";
import { isStoryboardModel } from "./storyboard-models";

type Message = { role: string; content: string };
type Progress = (chars: number, content: string, thinking: number) => void;

/** Streams the completion when the provider supports SSE, reporting progress; falls back to plain JSON. */
async function chat(messages: Message[], onProgress: Progress, signal: AbortSignal, model: string) {
  const idle = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const resetIdleTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(() => idle.abort(), STORYBOARD_IDLE_MS);
  };
  resetIdleTimer();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const provider = textProvider(model);
    const response = await providerFetch(provider.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${provider.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: provider.model, messages, stream: true }),
      signal: AbortSignal.any([signal, idle.signal]),
    }, STORYBOARD_TIMEOUT_MS);
    if (!response.headers.get("content-type")?.includes("text/event-stream")) {
      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new Error("文本接口返回格式不匹配，请核对所选服务商文档。");
      return content;
    }
    if (!response.body) throw new Error("文本接口没有返回内容，请重试。");
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = "", content = "", thinking = 0, last = 0;
    let finished = false;
    while (!finished) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = done ? "" : lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") { finished = true; break; }
        let chunk;
        try { chunk = JSON.parse(data); } catch { continue; }
        if (chunk?.error) throw new Error("文本服务返回了错误，分镜未生成，请稍后重试。");
        const choice = chunk?.choices?.[0];
        const delta = choice?.delta;
        const written = typeof delta?.content === "string" ? delta.content : "";
        const reasoning = typeof delta?.reasoning_content === "string" ? delta.reasoning_content : "";
        if (written || reasoning) resetIdleTimer();
        content += written;
        thinking += reasoning.length;
        // Some compatible providers emit a terminal choice but leave the SSE connection open.
        // Append its final delta before stopping; do not wait for a separate [DONE] frame.
        if (choice?.finish_reason === "stop") { finished = true; break; }
        if (choice?.finish_reason === "length") throw new Error("模型达到输出长度上限，分镜可能不完整。请减少文案长度或选择更精简的分镜密度后再手动生成。");
        if (choice?.finish_reason === "content_filter") throw new Error("分镜输出被服务商内容审核中止，请检查文案；未自动重试。");
        if (choice?.finish_reason) throw new Error("模型以非正常方式结束，分镜未完成；未自动重试，请检查服务商记录。");
      }
      if (Date.now() - last > 500) { onProgress(content.length, content, thinking); last = Date.now(); }
      if (done) break;
    }
    if (!content) throw new Error("文本接口没有返回内容，请重试。");
    onProgress(content.length, content, thinking);
    return content;
  } catch (error) {
    if (idle.signal.aborted) throw new Error("拆分分镜超时：文本模型连续 4 分钟没有返回内容。请稍后重试。");
    throw error;
  } finally {
    clearTimeout(timer);
    if (reader) void reader.cancel().catch(() => {});
  }
}

export async function storyboardResponse(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "请求格式不正确。" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ error: "请求格式不正确。" }, { status: 400 });
  if (body.storyboardModel !== undefined && !isStoryboardModel(body.storyboardModel)) return Response.json({ error: "请选择支持的分镜模型。" }, { status: 400 });
  // Legacy API callers without a selection retain the server's configured model.
  const model = body.storyboardModel as string | undefined ?? (process.env.TOAPIS_TEXT_MODEL || "deepseek-v4-pro");
  const encoder = new TextEncoder();
  const cancelled = new AbortController();
  const totalTimeout = AbortSignal.timeout(STORYBOARD_TIMEOUT_MS);
  const signal = AbortSignal.any([request.signal, cancelled.signal, totalTimeout]);
  // NDJSON stream: {type:"progress"} lines while the model writes, then one {type:"result"} or {type:"error"}.
  const stream = new ReadableStream({
    cancel() { cancelled.abort(); },
    async start(controller) {
      const disconnected = () => request.signal.aborted || cancelled.signal.aborted;
      const send = (event: object) => {
        if (!disconnected()) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        const text = validText(body.text);
        const density: Density = typeof body.shotDensity === "string" && Object.hasOwn(densityChars, body.shotDensity) ? body.shotDensity as Density : "标准";
        const platform: Platform = platforms.includes(body.platform as Platform) ? body.platform as Platform : "抖音";
        const genre: Genre = genres.includes(body.genre as Genre) ? body.genre as Genre : "知识";
        const pack = packOf(body.style);
        const { messages, targetShots } = storyboardMessages({ text, style: styleBrief(body.style), ratio: body.ratio === "9:16" ? "9:16" : "16:9", pace: body.pace === "标准" ? "标准" : "紧凑", density, platform, genre, emphasis: !!pack && packLooks[pack].emphasis });
        send({ type: "progress", phase: "planning", stage: "正在连接模型，准备规划镜头", shots: 0, targetShots });
        const history: Message[] = [...messages];
        let problems: string[] = [];
        const started = Date.now();
        for (let attempt = 0; attempt < 2; attempt++) {
          const content = await chat(history, (chars, partial) => {
            const narrations = [...partial.matchAll(/"narration"\s*:\s*("(?:\\.|[^"\\])*")/g)].flatMap(match => {
              try { const value: unknown = JSON.parse(match[1]); return typeof value === "string" ? [value] : []; } catch { return []; }
            });
            send({ type: "progress", phase: chars ? "writing" : "planning", stage: chars ? attempt ? "正在按校验意见重写" : "正在编写分镜" : "正在规划镜头，尚未输出分镜", elapsedSeconds: Math.round((Date.now() - started) / 1000), chars, shots: narrations.length, drafts: narrations.slice(-3).map(narration => narration.slice(0, 280)), targetShots });
          }, signal, model);
          send({ type: "progress", phase: "validating", stage: "正在校验旁白完整性与分镜格式", elapsedSeconds: Math.round((Date.now() - started) / 1000), shots: 0, targetShots });
          let parsed: unknown;
          try { parsed = parseModelJson(content); } catch { problems = ["输出不是合法JSON。"]; }
          if (parsed) {
            const checked = validateStoryboard(parsed, text);
            problems = checked.problems;
            if (problems.length && problems.every(p => /遗漏|重复|改写/.test(p))) {
              // Keep the model's shot structure but re-cut the real source text, instead of paying for another full rewrite.
              const fixed = repairNarration(parsed, text) as { repairedShots?: number[] };
              const repaired = validateStoryboard(fixed, text);
              if (!repaired.problems.length && repaired.result) { send({ type: "result", ...repaired.result, shotDensity: density, targetShots, repairedShots: fixed.repairedShots ?? [] }); return; }
            }
            if (!problems.length && checked.result) { send({ type: "result", ...checked.result, shotDensity: density, targetShots }); return; }
          }
          if (attempt || Date.now() - started > STORYBOARD_TIMEOUT_MS - STORYBOARD_IDLE_MS) break;
          send({ type: "progress", stage: `校验未通过（${problems.join("；")}），自动重写一次`, shots: 0, targetShots });
          history.push({ role: "assistant", content }, { role: "user", content: `上一次输出不合格：${problems.join("；")}请保留原有的镜头结构和画面设计，只修正这些问题：narration 必须逐字取自原文、按顺序完整覆盖、不重复不改写。重新输出完整JSON。` });
        }
        throw new Error(`分镜未通过校验（${problems.join("；")}），请重试。`);
      } catch (error) {
        const message = totalTimeout.aborted
          ? "拆分分镜等待超过 10 分钟，请稍后重试。长文案可先用「精简」分镜密度。"
          : error instanceof Error ? error.message : "分镜生成失败，请重试。";
        send({ type: "error", error: message });
      } finally {
        if (!cancelled.signal.aborted) controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
