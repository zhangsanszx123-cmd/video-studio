import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { douyinAuthorizeUrl, DouyinAuthError } from "@/lib/douyin";
import { currentAccount } from "@/lib/session";

export const dynamic = "force-dynamic";
const stateCookie = "yingke_douyin_oauth_state";
const modeCookie = "yingke_douyin_oauth_mode";

export async function GET(request: Request) {
  try {
    const linking = new URL(request.url).searchParams.get("link") === "1";
    if (linking && !(await currentAccount())) throw new DouyinAuthError("请先登录原账号，再绑定抖音。");
    const state = randomBytes(32).toString("base64url");
    const jar = await cookies();
    const options = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.NODE_ENV === "production",
      path: "/api/auth/douyin/callback",
      maxAge: 10 * 60,
    };
    jar.set(stateCookie, state, options);
    jar.set(modeCookie, linking ? "link" : "login", options);
    return NextResponse.redirect(douyinAuthorizeUrl(state));
  } catch (error) {
    const message = error instanceof DouyinAuthError ? error.message : "暂时无法连接抖音，请稍后再试。";
    const login = new URL("/login", request.url);
    login.searchParams.set("error", message);
    return NextResponse.redirect(login);
  }
}
