import Link from "next/link";
import AdminShell, { AdminHeading } from "@/components/admin-shell";
import { adminAccounts, adminDate, adminProjects, projectStatus } from "@/lib/admin-projects";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "管理后台 · 映刻" };

export default async function AdminPage() {
  const admin = await requireAdmin();
  const [accounts, projects] = await Promise.all([adminAccounts(), adminProjects()]);
  return <AdminShell active="/admin">
    <AdminHeading title="管理总览" description={`${admin.name}，查看平台账号和视频创作情况。`} icon="overview" />
    <dl className="admin-metrics">
      <div><dt>注册用户</dt><dd>{accounts.length}</dd></div>
      <div><dt>已停用账号</dt><dd>{accounts.filter(user => user.disabled).length}</dd></div>
      <div><dt>项目总数</dt><dd>{projects.length}</dd></div>
      <div><dt>已成片项目</dt><dd>{projects.filter(({ project }) => project.finalVideoId).length}</dd></div>
    </dl>
    <section className="account-panel admin-wide">
      <div className="account-heading"><h2>最近更新的项目</h2><Link className="link-button" href="/admin/projects">查看全部项目</Link></div>
      {projects.length ? <ul className="admin-recent">
        {projects.slice(0, 6).map(({ owner, project }) => <li key={`${owner.id}/${project.id}`}>
          <Link href={`/admin/projects/${owner.id}/${project.id}`}>{project.name}</Link>
          <span>{owner.name}</span><span>{projectStatus(project)}</span><span>{adminDate.format(project.updatedAt)}</span>
        </li>)}
      </ul> : <p>目前没有可管理的项目。</p>}
    </section>
  </AdminShell>;
}
