"use client";
import { useEffect, useRef, useState } from "react";
import { STORYBOARD_CLIENT_TIMEOUT_MS } from "./storyboard-timeout";
import { IMAGE_CLIENT_QUERY_MS } from "./image-timeouts";

export async function api<T = Record<string, unknown>>(url: string, init?: RequestInit & { json?: unknown; timeout?: number }): Promise<T> {
  const { json, timeout = 120_000, ...rest } = init || {};
  const response = await fetch(url, {
    cache: "no-store", ...rest, signal: AbortSignal.timeout(timeout),
    ...(json !== undefined ? { method: rest.method || "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `请求失败（HTTP ${response.status}）`);
  return data as T;
}
export const message = (e: unknown, fallback: string) => e instanceof Error ? e.message : fallback;
export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export type ImageState = { status: string; progress: number; url?: string; error?: string };
export const imageDone = (s?: ImageState) => s?.status === "completed" && !!s.url;
export const imageFailed = (s?: ImageState) => s?.status === "failed";

/** Query/download errors never authorise another paid generation. */
export async function queryImageState(id: string): Promise<ImageState> {
  try {
    const state = await api<ImageState>(`/api/images/${encodeURIComponent(id)}`, { timeout: IMAGE_CLIENT_QUERY_MS });
    if (state.status === "completed" && !state.url) return { ...state, status: "query_error", error: "图片尚未下载完成，正在重试查询。" };
    return state;
  } catch (e) { return { status: "query_error", progress: 0, error: message(e, "查询失败") }; }
}

/** Polls every image task until it completes or fails; local cache hits return instantly. */
export function useImageTasks(taskIds: string[], publicProjectId?: string, initialStates?: Record<string, ImageState>) {
  const [states, setStates] = useState<Record<string, ImageState>>(initialStates ?? {});
  const [tick, setTick] = useState(0);
  const settled = useRef(new Set<string>());
  const key = [...new Set(taskIds)].sort().join(",");
  useEffect(() => {
    let cancelled = false; let timer: ReturnType<typeof setTimeout>;
    const ids = key ? key.split(",") : [];
    async function poll() {
      if (publicProjectId) {
        try {
          const snapshot = await api<{ states: Record<string, ImageState> }>(`/api/public/projects/${publicProjectId}/data/snapshot`);
          if (!cancelled) { setStates(snapshot.states); timer = setTimeout(poll, 15000); }
        } catch { if (!cancelled) setStates({}); }
        return;
      }
      const pending = ids.filter(id => !settled.current.has(id));
      await Promise.all(pending.map(async id => {
        const state = await queryImageState(id);
        if (cancelled) return;
        if (imageDone(state) || imageFailed(state)) settled.current.add(id);
        if (!cancelled) setStates(prev => ({ ...prev, [id]: state }));
      }));
      if (!cancelled && ids.some(id => !settled.current.has(id))) timer = setTimeout(poll, 5000);
    }
    poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [key, tick, publicProjectId]);
  /** Re-query tasks that ended in a query error (network hiccups), without re-submitting them. */
  const retry = () => { for (const [id, s] of Object.entries(states)) if (s.status === "query_error") settled.current.delete(id); setTick(n => n + 1); };
  return { states, retry };
}

export type Job = { id: string; status: string; stage: string; progress: number; url?: string; seconds?: number; hasCover?: boolean; hasBgm?: boolean; kind?: string; signature?: string; ratio?: "16:9" | "9:16" };
export const jobActive = (job?: Job | null) => !!job && ["queued", "rendering"].includes(job.status);

export type StoryboardProgress = { stage: string; shots: number; targetShots: number; chars?: number; phase?: "planning" | "writing" | "validating"; elapsedSeconds?: number; drafts?: string[] };
/** Reads the NDJSON storyboard stream: progress events, then a single result or error. */
export async function streamStoryboard<T>(body: unknown, onProgress: (p: StoryboardProgress) => void): Promise<T> {
  const signal = AbortSignal.timeout(STORYBOARD_CLIENT_TIMEOUT_MS);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const response = await fetch("/api/storyboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
    if (!response.body) throw new Error("没有收到分镜数据。");
    if (!response.ok) throw new Error((await response.json()).error || "拆分分镜失败。");
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = "";
    for (;;) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = done ? "" : lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === "progress") onProgress(event);
        else if (event.type === "error") throw new Error(event.error);
        else if (event.type === "result") return event as T;
      }
      if (done) break;
    }
    throw new Error("分镜生成中断，请重试。");
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) {
      throw new Error("拆分分镜等待超时，请稍后重试。长文案可先用「精简」分镜密度。");
    }
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error("没有完整收到分镜结果，请检查连接后重试。");
    }
    throw error;
  } finally {
    if (reader) void reader.cancel().catch(() => {});
  }
}

export async function generateSpeech(text: string, speed = 1) {
  const response = await fetch("/api/speech", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, speed }), signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "生成配音失败。");
  const id = response.headers.get("X-Speech-Id");
  await response.arrayBuffer();
  if (!id) throw new Error("未获得配音记录，请重试。");
  return id;
}
