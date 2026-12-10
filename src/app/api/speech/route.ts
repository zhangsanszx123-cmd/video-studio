import { studioRoute } from "@/lib/session";
import { errorResponse, providerFetch, requiredEnv, validText } from "@/lib/providers";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { speechDirectory, speechPath } from "@/lib/speech-assets";
import { normalizeSpeed } from "@/lib/script-check";
import { makeCaptions, toSrt, type TimedWord } from "@/lib/subtitles";
import { isSpeechPermissionError, speechPermissionError } from "@/lib/speech-provider-error";
export const runtime = "nodejs";
export const POST = studioRoute(async function POST(request: Request) {
  try {
    const input = await request.json();
    const text = validText(input.text);
    const speed = normalizeSpeed(input.speed);
    const voice = process.env.VOLCENGINE_TTS_VOICE_ID || "multi_female_mizai_v3_uranus_bigtts";
    const response = await providerFetch(`https://voice.cn-beijing.volces.com/api/v3/text-to-speech/${encodeURIComponent(voice)}/streaming`, {
      method: "POST", headers: { "X-Api-Key": requiredEnv("VOLCENGINE_TTS_API_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: "doubao-seed-tts-3.0", language_code: "zh", enable_subtitle: true, output_format: { format: "mp3", sample_rate: 24000 }, voice_settings: { speed } }),
    });
    const reader = response.body?.getReader();
    if (!reader) throw new Error("没有收到音频数据。");
    const decoder = new TextDecoder();
    let pending = "", finished = false, total = 0;
    const chunks: Buffer[] = [];
    const words: TimedWord[] = [];
    function consume(line: string) {
      if (!line.trim()) return;
      const event = JSON.parse(line);
      if (event.event === "alignment" && Array.isArray(event.words)) words.push(...event.words);
      if (event.event === "error") throw new Error("配音服务返回错误，请检查服务权限或重试。");
      if (event.event === "audio") {
        const chunk = Buffer.from(event.audio, "base64"); total += chunk.length;
        if (total > 30 * 1024 * 1024) throw new Error("音频过大，请缩短文案。");
        chunks.push(chunk);
      }
      if (event.event === "final") finished = event.reason === "TTS_STREAM_FINAL_REASON_CLOSED";
    }
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        const lines = pending.split("\n"); pending = lines.pop() || "";
        for (const line of lines) consume(line);
      }
      consume(pending + decoder.decode());
    } finally { await reader.cancel().catch(() => {}); }
    if (!finished || !total) throw new Error("音频未完整生成，请重试。");
    const captions = makeCaptions(words);
    if (!captions.length) throw new Error("配音接口未返回字幕时间戳，请重试，避免生成不同步字幕。");
    const id = randomUUID(), audio = Buffer.concat(chunks);
    await mkdir(speechDirectory(), { recursive: true });
    await Promise.all([writeFile(speechPath(id,"mp3"),audio),writeFile(speechPath(id,"json"),JSON.stringify({text,captions,words,speed})),writeFile(speechPath(id,"srt"),toSrt(captions))]);
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Speech-Id": id, "Content-Disposition": 'inline; filename="mizai.mp3"' } });
  } catch (error) {
    if (isSpeechPermissionError(error)) {
      return Response.json({ error: speechPermissionError }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }
    return errorResponse(error);
  }
});
