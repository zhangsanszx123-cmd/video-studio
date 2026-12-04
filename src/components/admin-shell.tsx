import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAdmin } from "@/app/account-actions";
import { requireAdmin } from "@/lib/session";
import "./admin.css";

const tabs = [["/admin", "管理总览", "overview"], ["/admin/users", "注册用户", "users"], ["/admin/projects", "用户项目", "projects"], ["/admin/settings", "后台账号", "settings"]] as const;

export function AdminIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    projects: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h5",
    settings: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 8v4l3 2",
    exit: "M9 5H4v14h5 M14 8l4 4-4 4 M8 12h10",
  };
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name] ?? paths.overview} /></svg>;
}

export function AdminHeading({ title, description, icon = "users" }: { title: string; description: string; icon?: string }) {
  return <div className="console-heading"><span className="console-heading-icon"><AdminIcon name={icon} /></span><div><h1>{title}</h1><p>{description}</p></div></div>;
}

export default async function AdminShell({ active, children }: { active: string; children: ReactNode }) {
  const admin = await requireAdmin();
  const current = tabs.find(([href]) => href === active);
  return <div className="admin-console">
    <aside className="console-sidebar">
      <Link href="/admin" className="console-brand"><span className="console-logo">映</span><span><strong>映刻</strong><small>管理控制台</small></span></Link>
      <p className="console-nav-label">工作空间</p>
      <nav aria-label="后台管理">{tabs.map(([href, label, icon]) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined}><AdminIcon name={icon} />{label}</Link>)}</nav>
      <div className="console-sidebar-bottom"><Link href="/"><AdminIcon name="exit" />返回创作工作台</Link>
        <div className="console-admin"><span className="console-avatar">{admin.name.slice(0, 1).toUpperCase()}</span><span><strong>{admin.name}</strong><small>系统管理员</small></span></div>
      </div>
    </aside>
    <div className="console-workspace">
      <header className="console-topbar"><div><Link href="/admin">管理后台</Link><span aria-hidden>/</span><strong>{current?.[1]}</strong></div>
        <div className="console-top-actions"><Link href="/admin/settings">账号设置</Link><form action={signOutAdmin}><button type="submit"><AdminIcon name="exit" />退出</button></form></div>
      </header>
      <main className="console-main">{children}</main>
      <footer className="console-footer">映刻 · 视频创作管理平台</footer>
    </div>
  </div>;
}
