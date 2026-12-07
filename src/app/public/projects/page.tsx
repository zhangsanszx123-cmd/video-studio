import Link from "next/link";
import { listPublicProjects } from "@/lib/public-projects";
import { currentAccount } from "@/lib/session";
import SiteHeader from "@/components/site-header";
import { withImageVariant } from "@/lib/image-variant";
export const dynamic = "force-dynamic";
export const metadata = { title: "创作广场 · 映刻" };

export default async function PublicProjectsPage() {
  const [projects, user] = await Promise.all([listPublicProjects(), currentAccount()]);
  return <div className="public-square-page">
    <SiteHeader signedIn={!!user} active="square" />
    <main className="public-project-shell"><div className="public-project-heading"><p className="muted">创作者公开分享</p><h1>创作广场</h1><p>看看一段文案，如何变成分镜与成片。</p></div>
      {projects.length ? <div className="public-project-grid">{projects.map(project => {
        const image = project.shots.find(s => s.imageUrl)?.imageUrl;
        return <Link className="public-project-card" href={`/projects/${project.id}/${project.shots.length ? "storyboard" : "setup"}`} key={project.id}>
          <div className="public-project-thumbnail">{image
            // eslint-disable-next-line @next/next/no-img-element -- project-scoped media checks visibility on every request
            ? <img loading="lazy" decoding="async" src={withImageVariant(image, "thumb")} alt="" /> : <span>{project.title.slice(0, 12)}</span>}</div>
          <div><span className="chip">{project.style}</span><h2>{project.title}</h2><p>{project.text.slice(0, 100) || "查看项目分镜与创作内容"}</p><span className="muted">{project.shots.length} 个分镜 · {project.ratio}{project.videoUrl ? " · 已成片" : ""}</span></div>
        </Link>;
      })}</div> : <div className="empty-state"><h2>广场还没有作品</h2><p>登录后，在“我的项目”中选择“公开到广场”，分享你的创作。</p><Link className="button primary" href="/login">登录创作</Link></div>}
    </main>
  </div>;
}
