import Link from "next/link";
import AdminShell, { AdminHeading } from "@/components/admin-shell";
import AdminUserToggle from "@/components/admin-user-toggle";
import AdminPagination, { pageNumber } from "@/components/admin-pagination";
import { adminAccounts, adminDate, adminProjects } from "@/lib/admin-projects";

export const metadata = { title: "注册用户 · 映刻管理后台" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 254) : "";
  const status = params.status === "disabled" || params.status === "active" ? params.status : "";
  const [accounts, projects] = await Promise.all([adminAccounts(), adminProjects()]);
  const counts = new Map<string, number>();
  for (const { owner } of projects) counts.set(owner.id, (counts.get(owner.id) ?? 0) + 1);
  const results = accounts.filter(user =>
    `${user.name} ${user.email} ${user.douyinNickname ?? ""} ${user.douyinOpenId ?? ""} ${user.id}`.toLowerCase().includes(query.toLowerCase()) &&
    (!status || user.disabled === (status === "disabled")));
  const { page, pages, size } = pageNumber(params.page, results.length);
  const visible = results.slice((page - 1) * size, page * size);
  return <AdminShell active="/admin/users">
    <AdminHeading title="注册用户" description="查看注册账号、管理用户状态与创作项目。" />
    <form className="console-filters" action="/admin/users">
      <input className="input console-search" type="search" name="q" defaultValue={query} placeholder="搜索昵称、抖音账号或用户 ID" aria-label="搜索昵称、抖音账号或用户 ID" maxLength={254} />
      <select className="input" name="status" defaultValue={status} aria-label="用户状态"><option value="">全部状态</option><option value="active">已启用</option><option value="disabled">已禁用</option></select>
      <button className="button primary">搜索</button><Link className="button ghost" href="/admin/users">重置</Link>
    </form>
    <div className="console-table-panel"><div className="console-table-scroll" role="region" tabIndex={0} aria-label="注册用户表格">
      <table className="console-table"><thead><tr><th scope="col">用户</th><th scope="col">状态</th><th scope="col">创作项目</th><th scope="col">注册时间</th><th scope="col" className="console-align-right">操作</th></tr></thead>
        <tbody>{visible.map((user, index) => <tr key={user.id}>
          <td><div className="console-user-cell"><span className={`console-avatar color-${index % 4}`}>{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.authProvider === "douyin" ? user.name : user.email}</strong><small>{user.authProvider === "douyin" ? "抖音授权用户" : user.name}</small><span className="console-user-id">ID {user.id}</span></div></div></td>
          <td><span className={`console-status ${user.disabled ? "disabled" : "active"}`}>{user.disabled ? "已禁用" : "已启用"}</span></td>
          <td><Link className="console-text-action" href={`/admin/projects?owner=${user.id}`}>{counts.get(user.id) ?? 0} 个项目</Link></td>
          <td className="console-date">{adminDate.format(user.createdAt)}</td>
          <td><div className="console-row-actions"><Link className="console-text-action" href={`/admin/users/${user.id}`}>详情</Link><AdminUserToggle id={user.id} disabled={user.disabled} /></div></td>
        </tr>)}</tbody>
      </table>
      {!visible.length && <div className="console-empty"><h2>{query || status ? "没有匹配的用户" : "还没有注册用户"}</h2><p>{query || status ? "调整搜索条件，或重置筛选查看全部用户。" : "用户注册后会显示在这里。"}</p></div>}
    </div></div>
    <AdminPagination total={results.length} page={page} pages={pages} pathname="/admin/users" filters={{ q: query, status }} />
  </AdminShell>;
}
