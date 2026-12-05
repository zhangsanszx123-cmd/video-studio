import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AccountError, linkDouyinAccount, loginDouyinAccount } from "@/lib/accounts";
import { DouyinAuthError, exchangeDouyinCode } from "@/lib/douyin";
import { currentAccount, sessionToken, setSession } from "@/lib/session";

export const dynamic = "force-dynamic";
const stateCookie = "yingke_douyin_oauth_state";
const modeCookie = "yingke_douyin_oauth_mode";

function sameState(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function loginRedirect(request: Request, message: string) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", message);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const expectedState = jar.get(stateCookie)?.value ?? "";
  const mode = jar.get(modeCookie)?.value;
  jar.delete(stateCookie);
  jar.delete(modeCookie);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  if (!expectedState || !state || !sameState(state, expectedState)) {
    return loginRedirect(request, "登录校验已失效，请重新发起抖音登录。");
  }
  if (url.searchParams.has("error") || !code || code.length > 512) {
    return loginRedirect(request, "你已取消抖音授权，可以重新登录。");
  }
  try {
    const profile = await exchangeDouyinCode(code);
    const previous = await sessionToken();
    const existing = mode === "link" ? await currentAccount() : null;
    if (mode === "link" && !existing) throw new AccountError("原账号登录已失效，请重新登录后绑定。");
    const token = existing
      ? await linkDouyinAccount(existing.id, profile, previous)
      : await loginDouyinAccount(profile, previous);
    await setSession(token);
    return NextResponse.redirect(new URL(existing ? "/account?tab=security" : "/", request.url));
  } catch (error) {
    if (!(error instanceof DouyinAuthError) && !(error instanceof AccountError)) console.error("Douyin login failed", error);
    const message = error instanceof DouyinAuthError || error instanceof AccountError ? error.message : "抖音登录失败，请稍后再试。";
    return loginRedirect(request, message);
  }
}
