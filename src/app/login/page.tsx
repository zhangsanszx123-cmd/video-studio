import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/account-forms";
import AccountShell from "@/components/account-shell";
import { currentAccount } from "@/lib/session";

export const metadata = { title: "登录 · 映刻" };

export default async function LoginPage() {
  if (await currentAccount()) redirect("/");
  return <AccountShell variant="auth">
    <section className="account-panel" aria-labelledby="login-title">
      <h1 id="login-title">登录映刻</h1>
      <p>登录后，继续制作你的视频。</p>
      <AuthForm mode="login" />
      <p className="account-switch">还没有账号？<Link href="/register">注册账号</Link></p>
    </section>
  </AccountShell>;
}
