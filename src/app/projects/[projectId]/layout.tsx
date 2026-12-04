import ProjectProvider from "@/components/project-provider";
import { requireAccount } from "@/lib/session";

export default async function Layout({ children, params }: LayoutProps<"/projects/[projectId]">) {
  const user = await requireAccount();
  const { projectId } = await params;
  return <ProjectProvider key={`${user.id}:${projectId}`} id={projectId}>{children}</ProjectProvider>;
}
