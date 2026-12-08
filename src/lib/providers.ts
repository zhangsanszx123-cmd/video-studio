import "server-only";
import { grsaiBase, grsaiKey } from "./grsai";
import { providerFailure } from "./provider-error";

export function textProvider(model: string) {
  return model.startsWith("grsai:")
    ? { url: `${grsaiBase()}/v1/chat/completions`, key: grsaiKey(), model: model.slice(6) }
    : { url: toapisUrl("/chat/completions"), key: requiredEnv("TOAPIS_API_KEY"), model };
}

export function requiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(process.env.YINGKE_LOCAL_MODE === "1" ? `请在“API 配置”中填写 ${name}` : `请在 .env.local 中配置 ${name}`);
  return value;
}

export function toapisUrl(path: string) {
  return `${(process.env.TOAPIS_BASE_URL || "https://toapis.cn/v1").replace(/\/$/, "")}${path}`;
}

export async function providerFetch(url: string, init: RequestInit, timeoutMs = 120_000) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const response = await fetch(url, { ...init, cache: "no-store", signal });
  if (!response.ok) {
    throw await providerFailure(response, new URL(url).hostname.includes("grsai") ? "Grsai " : "服务商");
  }
  return response;
}

export function errorResponse(error: unknown) {
  return Response.json({ error: error instanceof Error ? error.message : "请求失败，请重试。" }, { status: 400 });
}

export function validText(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 10000) throw new Error("请输入 1–10000 字文案。");
  return value.trim();
}
