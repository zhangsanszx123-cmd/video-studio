import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/account-forms";
import AccountShell from "@/components/account-shell";
import { currentAdmin } from "@/lib/session";

export const metadata = { title: "后台登录 · 映刻" };

export default async function AdminLogin() {
  if (await currentAdmin()) redirect("/admin");
  return <AccountShell variant="auth">
    <section className="account-panel">
      <h1>后台登录</h1>
      <p>使用独立的管理员账号登录。</p>
      <AuthForm mode="admin-login" />
      <p className="account-switch"><Link href="/">返回工作台</Link></p>
    </section>
  </AccountShell>;
}
