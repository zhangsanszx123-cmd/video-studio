import AdminShell, { AdminHeading } from "@/components/admin-shell";
import { PasswordForm } from "@/components/account-forms";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "后台账号 · 映刻管理后台" };

export default async function AdminSettings() {
  const admin = await requireAdmin();
  return <AdminShell active="/admin/settings">
    <AdminHeading title="后台账号" description="查看管理员资料并管理后台登录密码。" icon="settings" />
    <section className="account-panel console-settings">
      <h2>{admin.name}</h2><p>{admin.email}</p>
      <PasswordForm admin />
    </section>
  </AdminShell>;
}
