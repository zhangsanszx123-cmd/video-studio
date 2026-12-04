import Link from "next/link";
import { AdminProjectForms } from "@/components/admin-project-forms";
import AdminShell from "@/components/admin-shell";
import { adminDate, adminProject, projectStatus } from "@/lib/admin-projects";

export const metadata = { title: "项目详情 · 映刻" };

export default async function AdminProjectPage({ params }: { params: Promise<{ ownerId: string; projectId: string }> }) {
  const { ownerId, projectId } = await params;
  const { owner, project } = await adminProject(ownerId, projectId);
  return <AdminShell active="/admin/projects">
    <Link className="link-button" href={`/admin/projects?owner=${ownerId}`}>返回此工作区的项目</Link>
    <div className="account-heading"><div><h1>{project.name}</h1><p>{owner.name}{owner.email && `（${owner.email}）`}</p></div></div>
    <dl className="admin-metrics">
      <div><dt>项目状态</dt><dd>{projectStatus(project)}</dd></div>
      <div><dt>分镜数量</dt><dd>{project.shots.length}</dd></div>
      <div><dt>画面比例</dt><dd>{project.config.ratio}</dd></div>
      <div><dt>最近更新</dt><dd className="console-small-metric">{adminDate.format(project.updatedAt)}</dd></div>
    </dl>
    <div className="admin-detail-columns">
      <section className="account-panel admin-details"><h2>项目文案</h2>
        {project.meta.title && <h3>{project.meta.title}</h3>}
        <p className="admin-script">{project.text || "此项目还没有文案。"}</p>
      </section>
      <AdminProjectForms ownerId={ownerId} projectId={projectId} name={project.name} revision={project.revision ?? 0} />
    </div>
  </AdminShell>;
}
