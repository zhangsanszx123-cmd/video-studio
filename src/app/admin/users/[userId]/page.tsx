import Link from "next/link";
import { notFound } from "next/navigation";
import AdminShell, { AdminHeading } from "@/components/admin-shell";
import AdminUserToggle from "@/components/admin-user-toggle";
import { adminAccounts, adminDate, adminProjects, projectStatus } from "@/lib/admin-projects";

export const metadata = { title: "用户详情 · 映刻管理后台" };

export default async function UserDetails({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const user = (await adminAccounts()).find(account => account.id === userId);
  if (!user) notFound();
  const projects = await adminProjects(userId);
  return <AdminShell active="/admin/users">
    <AdminHeading title="用户详情" description="查看账号资料和该用户创建的全部项目。" />
    <Link className="console-text-action" href="/admin/users">返回注册用户</Link>
    <section className="account-panel console-profile">
      <span className="console-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
      <div><h2>{user.name}</h2><p>{user.authProvider === "douyin" ? `抖音授权用户 · ${user.douyinNickname || user.name}` : user.email}</p><small>ID {user.id}</small></div>
      <span className={`console-status ${user.disabled ? "disabled" : "active"}`}>{user.disabled ? "已禁用" : "已启用"}</span><AdminUserToggle id={user.id} disabled={user.disabled} />
    </section>
    <dl className="admin-metrics"><div><dt>注册时间</dt><dd className="console-small-metric">{adminDate.format(user.createdAt)}</dd></div><div><dt>项目总数</dt><dd>{projects.length}</dd></div><div><dt>已成片项目</dt><dd>{projects.filter(({ project }) => project.finalVideoId).length}</dd></div></dl>
    <section className="console-table-panel"><div className="console-panel-title"><h2>用户项目</h2><Link className="console-text-action" href={`/admin/projects?owner=${user.id}`}>查看全部</Link></div>
      <div className="console-table-scroll" role="region" tabIndex={0} aria-label="用户项目表格"><table className="console-table"><thead><tr><th scope="col">项目名称</th><th scope="col">状态</th><th scope="col">分镜</th><th scope="col">最近更新</th></tr></thead>
        <tbody>{projects.slice(0, 10).map(({ project }) => <tr key={project.id}><td><Link className="console-text-action" href={`/admin/projects/${user.id}/${project.id}`}>{project.name}</Link></td><td>{projectStatus(project)}</td><td>{project.shots.length}</td><td>{adminDate.format(project.updatedAt)}</td></tr>)}</tbody>
      </table>{!projects.length && <div className="console-empty"><p>该用户还没有创建项目。</p></div>}</div>
    </section>
  </AdminShell>;
}
