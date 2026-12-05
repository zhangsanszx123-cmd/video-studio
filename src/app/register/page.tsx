import Link from "next/link";
import { redirect } from "next/navigation";
import AccountShell from "@/components/account-shell";
import { AuthForm } from "@/components/account-forms";
import { currentAccount } from "@/lib/session";

export const metadata = { title: "注册 · 映刻" };

export default async function RegisterPage() {
  if (await currentAccount()) redirect("/");
  return <AccountShell variant="auth">
    <section className="account-panel" aria-labelledby="register-title">
      <h1 id="register-title">创建映刻账号</h1>
      <p>填写邮箱和密码，建立自己的创作空间。</p>
      <AuthForm mode="register" />
      <p className="account-switch">已有账号？<Link href="/login">前往登录</Link></p>
    </section>
  </AccountShell>;
}
