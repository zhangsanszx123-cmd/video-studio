import { redirect } from "next/navigation";
import AccountShell from "@/components/account-shell";
import { AuthForm } from "@/components/account-forms";
import { currentAccount } from "@/lib/session";

export const metadata = { title: "登录 · 映刻" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  if (await currentAccount()) redirect("/");
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error.slice(0, 160) : undefined;
  return <AccountShell variant="auth">
    <section className="account-panel" aria-labelledby="login-title">
      <h1 id="login-title">登录映刻</h1>
      <p>使用邮箱登录，继续你的视频创作。</p>
      {error && <p className="banner is-error" role="alert">{error}</p>}
      <AuthForm mode="login" />
      <p className="account-switch">还没有账号？<Link href="/register">注册账号</Link></p>
    </section>
  </AccountShell>;
}
import Link from "next/link";
