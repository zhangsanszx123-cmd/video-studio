import Projects from "@/components/projects-home";
import { requireAccount } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "我的项目 · 映刻" };

export default async function ProjectsPage() {
  const user = await requireAccount();
  return <Projects key={user.id} account={{ legacyWorkspace: user.legacyWorkspace }} />;
}
