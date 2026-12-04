import Link from "next/link";
import AdminShell, { AdminHeading } from "@/components/admin-shell";
import AdminPagination, { pageNumber } from "@/components/admin-pagination";
import { adminAccounts, adminDate, adminProjects, projectStatus } from "@/lib/admin-projects";

export const metadata = { title: "用户项目 · 映刻管理后台" };

export default async function AdminProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const status = ["草稿", "制作中", "已成片"].includes(String(params.status)) ? String(params.status) : "";
  const accounts = await adminAccounts();
  const hasLegacy = !accounts.some(account => account.legacyWorkspace);
  const owner = accounts.some(account => account.id === params.owner) || (hasLegacy && params.owner === "legacy") ? String(params.owner) : "";
  const projects = await adminProjects(owner || undefined);
  const results = projects.filter(({ project, owner }) =>
    `${project.name} ${project.meta.title} ${owner.name} ${owner.email}`.toLowerCase().includes(query.toLowerCase()) &&
    (!status || projectStatus(project) === status));
  const { page, pages, size } = pageNumber(params.page, results.length);
  const visible = results.slice((page - 1) * size, page * size);
  return <AdminShell active="/admin/projects">
    <AdminHeading title="用户项目" description="统一查看各工作区的视频项目，管理项目文案和制作记录。" icon="projects" />
    <form className="console-filters" action="/admin/projects">
      <input className="input console-search" type="search" name="q" defaultValue={query} placeholder="搜索项目名称、标题或用户" aria-label="搜索项目" maxLength={120} />
      <select className="input" name="owner" defaultValue={owner} aria-label="所属用户">
        <option value="">全部工作区</option>
        {accounts.map(user => <option key={user.id} value={user.id}>{user.name}（{user.email}）</option>)}
        {hasLegacy && <option value="legacy">旧版工作区</option>}
      </select>
      <select className="input" name="status" defaultValue={status} aria-label="项目状态"><option value="">全部状态</option><option>草稿</option><option>制作中</option><option>已成片</option></select>
      <button className="button primary">搜索</button><Link className="button ghost" href="/admin/projects">重置</Link>
    </form>
    <section className="console-table-panel" aria-label="项目列表">
      <div className="console-table-scroll" tabIndex={0} role="region" aria-label="项目列表表格">
        <table className="console-table">
          <thead><tr><th scope="col">项目名称</th><th scope="col">所属用户</th><th scope="col">状态</th><th scope="col">分镜</th><th scope="col">最近更新</th><th scope="col" className="console-align-right">操作</th></tr></thead>
          <tbody>{visible.map(({ project, owner }) => <tr key={`${owner.id}/${project.id}`}>
            <td><strong>{project.name}</strong></td>
            <td>{owner.name}<small className="console-owner-email">{owner.email}</small></td>
            <td><span className={`console-status ${project.finalVideoId ? "active" : project.shots.length ? "working" : ""}`}>{projectStatus(project)}</span></td>
            <td>{project.shots.length}</td><td className="console-date">{adminDate.format(project.updatedAt)}</td>
            <td className="console-align-right"><Link className="console-text-action" href={`/admin/projects/${owner.id}/${project.id}`}>管理项目</Link></td>
          </tr>)}</tbody>
        </table>
        {!visible.length && <div className="console-empty"><h2>没有匹配的项目</h2><p>调整筛选条件，或重置后查看全部项目。</p></div>}
      </div>
    </section>
    <AdminPagination total={results.length} page={page} pages={pages} pathname="/admin/projects" filters={{ q: query, owner, status }} />
  </AdminShell>;
}
