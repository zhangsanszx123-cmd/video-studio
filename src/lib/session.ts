import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accountForToken, sessionSeconds, type AccountRealm } from "./accounts";
import { inWorkspace } from "./studio-data";

const cookieNames = { user: "yingke_session", admin: "yingke_admin_session" };

export async function sessionToken(realm: AccountRealm = "user") {
  return (await cookies()).get(cookieNames[realm])?.value;
}

export const currentAccount = cache(async () => accountForToken(await sessionToken()));
export const currentAdmin = cache(async () => accountForToken(await sessionToken("admin"), "admin"));

export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function requireAccount() {
  const user = await currentAccount();
  if (!user) redirect("/login");
  return user;
}

export async function setSession(token: string, realm: AccountRealm = "user") {
  (await cookies()).set(cookieNames[realm], token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.APP_URL ? new URL(process.env.APP_URL).protocol === "https:" : process.env.NODE_ENV === "production",
    path: realm === "admin" ? "/admin" : "/",
    maxAge: token ? sessionSeconds : 0,
  });
}

export function studioRoute<Args extends [Request, ...unknown[]]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args) => {
    const headers = { "Cache-Control": "private, no-store" };
    const request = args[0];
    const user = await currentAccount();
    if (!user) return Response.json({ error: "请先登录。" }, { status: 401, headers });
    const site = request.headers.get("sec-fetch-site");
    if ((site === "cross-site" || site === "same-site") && !["GET", "HEAD"].includes(request.method)) {
      return Response.json({ error: "请求来源无效。" }, { status: 403, headers });
    }
    return inWorkspace(user, async () => {
      const response = await handler(...args);
      if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", headers["Cache-Control"]);
      return response;
    });
  };
}
