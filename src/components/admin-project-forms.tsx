"use client";

import { useActionState } from "react";
import { removeManagedProject, renameManagedProject } from "@/app/admin/actions";

export function AdminProjectForms({ ownerId, projectId, name, revision }: { ownerId: string; projectId: string; name: string; revision: number }) {
  const [rename, renameAction, renaming] = useActionState(renameManagedProject.bind(null, ownerId, projectId), {});
  const [remove, removeAction, removing] = useActionState(removeManagedProject.bind(null, ownerId, projectId), {});
  return <section className="account-panel admin-details">
    <h2>项目操作</h2>
    <form action={renameAction} className="account-form">
      <label>项目名称<input className="input" name="name" defaultValue={name} required maxLength={80} /></label>
      <input type="hidden" name="revision" value={revision} />
      {rename.error && <p role="alert" className="banner is-error">{rename.error}</p>}
      {rename.success && <p role="status" className="account-success">{rename.success}</p>}
      <button className="button secondary" disabled={renaming || removing}>{renaming ? "正在保存…" : "保存名称"}</button>
    </form>
    <details className="admin-delete">
      <summary>删除项目</summary>
      <form action={removeAction} className="account-form">
        <p>项目的文案、分镜和设置将永久删除。已有的素材和导出文件会保留在服务端。</p>
        <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required />确认永久删除该项目</label>
        {remove.error && <p role="alert" className="banner is-error">{remove.error}</p>}
        <button className="button secondary admin-danger" disabled={removing || renaming}>{removing ? "正在删除…" : "永久删除项目"}</button>
      </form>
    </details>
  </section>;
}
