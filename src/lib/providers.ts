import "server-only";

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
    // Do not forward upstream bodies, which can contain credentials or internal URLs.
    throw new Error(`服务商请求失败（HTTP ${response.status}），请检查密钥、服务权限和账户余额。`);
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
