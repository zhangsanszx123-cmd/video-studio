import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { studioRoot } from "./studio-data";

export type HotTopic = { id: string; rank: number; title: string; heat: number; url: string };
export type DouyinTrends = { topics: HotTopic[]; rising: HotTopic[]; sourceUpdatedAt: string; fetchedAt: number; stale: boolean };
const ttl = 5 * 60_000;
const globals = globalThis as typeof globalThis & {
  douyinTrendsCache?: DouyinTrends;
  douyinTrendsPending?: Promise<DouyinTrends>;
  douyinTrendsRetryAt?: number;
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function parseDouyinTrends(body: unknown, fetchedAt = Date.now()): DouyinTrends {
  const envelope = record(body);
  const payload = record(record(envelope.data).data);
  if (Number(envelope.code) !== 200 || !Array.isArray(payload.word_list)) throw new Error("热榜数据暂时不可用，请稍后重试。");
  function normalize(items: unknown[], ranked: boolean): HotTopic[] {
    return items.flatMap((item, index) => {
      const value = record(item);
      const title = typeof value.word === "string" ? value.word.trim() : "";
      const position = Number(value.position);
      // The API includes an unranked pinned headline before the numbered chart.
      if (!title || (ranked && (!Number.isInteger(position) || position < 1))) return [];
      const heat = Number(value.hot_value);
      return [{
        id: String(value.sentence_id || value.group_id || title),
        rank: ranked ? position : index + 1,
        title,
        heat: Number.isFinite(heat) && heat > 0 ? heat : 0,
        url: `https://www.douyin.com/search/${encodeURIComponent(title)}`,
      }];
    });
  }
  const topics = normalize(payload.word_list, true).sort((a, b) => a.rank - b.rank);
  if (!topics.length) throw new Error("热榜暂时没有数据，请稍后重试。");
  return { topics, rising: normalize(Array.isArray(payload.trending_list) ? payload.trending_list : [], false), sourceUpdatedAt: typeof payload.active_time === "string" ? payload.active_time : "", fetchedAt, stale: false };
}

async function loadTrends(): Promise<DouyinTrends> {
  const cacheFile = path.join(studioRoot(), "douyin-hot-search.json");
  if (!globals.douyinTrendsCache) {
    try {
      const saved = JSON.parse(await readFile(cacheFile, "utf8")) as DouyinTrends;
      if (Array.isArray(saved.topics) && saved.topics.length && Array.isArray(saved.rising) && Number.isFinite(saved.fetchedAt)) globals.douyinTrendsCache = saved;
    } catch { /* No persisted snapshot yet. */ }
  }
  const cached = globals.douyinTrendsCache;
  if (cached && Date.now() - cached.fetchedAt < ttl) return { ...cached, stale: false };
  if ((globals.douyinTrendsRetryAt ?? 0) > Date.now()) {
    if (cached) return { ...cached, stale: true };
    throw new Error("热榜暂时无法更新，请稍后重试。");
  }
  const key = process.env.TIKHUB_API_KEY?.trim();
  if (!key) throw new Error("热榜服务尚未配置，请联系管理员。");
  try {
    const response = await fetch("https://api.tikhub.io/api/v1/douyin/web/fetch_hot_search_result", {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error("热榜服务暂时不可用。");
    const result = parseDouyinTrends(await response.json());
    globals.douyinTrendsCache = result;
    globals.douyinTrendsRetryAt = 0;
    try {
      await mkdir(studioRoot(), { recursive: true });
      await writeFile(cacheFile, JSON.stringify(result), { mode: 0o600 });
    } catch { /* In-memory caching still prevents repeated provider calls. */ }
    return result;
  } catch {
    globals.douyinTrendsRetryAt = Date.now() + 60_000;
    if (cached) return { ...cached, stale: true };
    throw new Error("热榜暂时无法更新，请稍后重试。");
  }
}

export function getDouyinTrends(): Promise<DouyinTrends> {
  if (globals.douyinTrendsPending) return globals.douyinTrendsPending;
  globals.douyinTrendsPending = loadTrends().finally(() => { globals.douyinTrendsPending = undefined; });
  return globals.douyinTrendsPending;
}
