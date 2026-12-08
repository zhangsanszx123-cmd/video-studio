// Also imported by offline render scripts: no server-only dependency here.
import { providerFailure } from "./provider-error";
export const GRSAI_NODES = ["https://grsai.dakka.com.cn", "https://grsaiapi.com"] as const;
export function grsaiBase() {
  const base = (process.env.GRSAI_BASE_URL || GRSAI_NODES[0]).replace(/\/$/, "");
  if (!GRSAI_NODES.some(node => node === base)) throw new Error("Grsai 节点请选择国内或全球官方节点。");
  return base;
}
export function grsaiKey() {
  const key = process.env.GRSAI_API_KEY?.trim();
  if (!key) throw new Error("请配置 GRSAI_API_KEY 后再使用 Grsai 模型。");
  return key;
}
export async function grsaiFetch(route: string, init: RequestInit = {}, base = grsaiBase(), timeout = 30_000) {
  const response = await fetch(`${base}${route}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${grsaiKey()}` }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw await providerFailure(response, "Grsai ");
  return response;
}
export function grsaiImagePayload(model: string, prompt: string, ratio: string, resolution: string, images?: string[]) {
  if (!["gpt-image-2", "gpt-image-2.5", "gpt-image-2.6"].includes(model)) throw new Error("请选择支持的 Grsai 生图模型。");
  if (resolution !== "1k") throw new Error("所选 Grsai 模型仅支持 1K，请调整图片清晰度。");
  if (!["16:9", "9:16", "3:4", "4:3"].includes(ratio)) throw new Error("Grsai 图片比例无效。");
  return { model, prompt, aspectRatio: ratio, quality: "auto", replyType: "async", outputFormat: "png", ...(images ? { images } : {}) };
}
export async function submitGrsaiImage(payload: object) {
  const base = grsaiBase();
  const data = await (await grsaiFetch("/v1/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }, base, 120_000)).json();
  if (typeof data.id !== "string" || !/^[a-zA-Z0-9_-]{1,175}$/.test(data.id)) throw new Error("Grsai 未返回有效任务 ID，请先核查原任务。");
  return `grsai_${base === GRSAI_NODES[0] ? "cn" : "global"}_${data.id}`;
}
export async function queryGrsaiImage(taskId: string) {
  const match = /^grsai_(cn|global)_([a-zA-Z0-9_-]{1,175})$/.exec(taskId);
  if (!match) throw new Error("Grsai 任务 ID 无效。");
  const data = await (await grsaiFetch(`/v1/api/result?id=${encodeURIComponent(match[2])}`, {}, GRSAI_NODES[match[1] === "cn" ? 0 : 1])).json();
  if (!["running", "succeeded", "failed", "violation"].includes(data.status)) throw new Error("Grsai 返回未知任务状态，请稍后重查原任务。");
  const status = data.status === "succeeded" ? "completed" : data.status === "running" ? "processing" : "failed";
  const url = data.results?.[0]?.url;
  if (status === "completed" && typeof url !== "string") throw new Error("Grsai 任务已完成但未返回图片，请检查原任务记录。");
  return { status, progress: status === "completed" ? 100 : Math.min(100, Math.max(0, Number(data.progress) || 0)), ...(status === "completed" ? { result: { data: [{ url }] } } : {}) };
}
