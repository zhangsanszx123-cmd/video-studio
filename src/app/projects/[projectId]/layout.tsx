import ProjectProvider from "@/components/project-provider";
import { currentAccount } from "@/lib/session";
import { getProject } from "@/lib/project-store";
import { inWorkspace } from "@/lib/studio-data";
import { getPublicWorkbench } from "@/lib/public-workbench";
import { notFound } from "next/navigation";

export default async function Layout({ children, params }: LayoutProps<"/projects/[projectId]">) {
  const user = await currentAccount();
  const { projectId } = await params;
  const own = user ? await inWorkspace(user, () => getProject(projectId)).catch(() => null) : null;
  if (own) return <ProjectProvider key={`${user!.id}:${projectId}`} id={projectId}>{children}</ProjectProvider>;
  const snapshot = await getPublicWorkbench(projectId).catch(() => notFound());
  return <ProjectProvider key={`public:${projectId}`} id={projectId} readOnly initialSnapshot={snapshot}>{children}</ProjectProvider>;
}
