import "server-only";
import type { DouyinProfile } from "./accounts";

const authorizeEndpoint = "https://open.douyin.com/platform/oauth/connect/";
const tokenEndpoint = "https://open.douyin.com/oauth/access_token/";
const userInfoEndpoint = "https://open.douyin.com/oauth/userinfo/";

export class DouyinAuthError extends Error {}

export function douyinConfig() {
  const clientKey = process.env.DOUYIN_CLIENT_KEY?.trim();
  const clientSecret = process.env.DOUYIN_CLIENT_SECRET?.trim();
  const redirectUri = process.env.DOUYIN_REDIRECT_URI?.trim();
  if (!clientKey || !clientSecret || !redirectUri) {
    throw new DouyinAuthError("抖音登录尚未配置，请联系管理员。");
  }
  try {
    new URL(redirectUri);
  } catch {
    throw new DouyinAuthError("抖音登录回调地址配置无效。");
  }
  return { clientKey, clientSecret, redirectUri };
}

export function douyinAuthorizeUrl(state: string) {
  const { clientKey, redirectUri } = douyinConfig();
  const url = new URL(authorizeEndpoint);
  url.searchParams.set("client_key", clientKey);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "user_info");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  return url;
}

type ProviderEnvelope<T> = { data?: T; message?: string };
type TokenData = { access_token?: string; open_id?: string; error_code?: number; description?: string };
type UserData = {
  avatar?: string;
  nickname?: string;
  open_id?: string;
  union_id?: string;
  error_code?: number | string;
  description?: string;
};

async function providerJson<T>(response: Response): Promise<ProviderEnvelope<T>> {
  if (!response.ok) throw new DouyinAuthError("抖音服务暂时不可用，请稍后再试。");
  try {
    return await response.json() as ProviderEnvelope<T>;
  } catch {
    throw new DouyinAuthError("抖音返回了无法识别的登录结果。");
  }
}

export async function exchangeDouyinCode(code: string): Promise<DouyinProfile> {
  const { clientKey, clientSecret } = douyinConfig();
  const body = new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, code, grant_type: "authorization_code" });
  const tokenResponse = await fetch(tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  const tokenEnvelope = await providerJson<TokenData>(tokenResponse);
  const token = tokenEnvelope.data;
  if (!token?.access_token || !token.open_id || Number(token.error_code ?? 0) !== 0) {
    console.error("Douyin token exchange failed", { errorCode: token?.error_code, message: token?.description || tokenEnvelope.message });
    throw new DouyinAuthError("抖音授权已失效，请重新扫码登录。");
  }

  const userResponse = await fetch(userInfoEndpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "access-token": token.access_token },
    body: "{}",
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  const userEnvelope = await providerJson<UserData>(userResponse);
  const user = userEnvelope.data;
  if (!user || Number(user.error_code ?? 0) !== 0 || !user.open_id || user.open_id !== token.open_id) {
    console.error("Douyin user info failed", { errorCode: user?.error_code, message: user?.description || userEnvelope.message });
    throw new DouyinAuthError("无法读取抖音账号信息，请重新授权。");
  }
  return {
    openId: user.open_id,
    unionId: user.union_id,
    nickname: user.nickname?.trim() || "抖音用户",
    avatar: user.avatar,
  };
}
