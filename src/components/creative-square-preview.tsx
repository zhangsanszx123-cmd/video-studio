import Link from "next/link";
import type { PublicProject } from "@/lib/public-projects";
import { withImageVariant } from "@/lib/image-variant";

export default function CreativeSquarePreview({ projects }: { projects: PublicProject[] }) {
  return <section className="creative-square-preview" aria-labelledby="creative-square-title">
    <header className="creative-square-heading"><div><h2 id="creative-square-title">创作广场</h2><p>看看大家的作品，走进文案、分镜与成片的制作过程。</p></div><Link className="button secondary" href="/public/projects">查看全部 <span aria-hidden="true">↗</span></Link></header>
    {projects.length ? <div className="public-project-grid">{projects.slice(0, 6).map(project => {
      const image = project.shots.find(s => s.imageUrl)?.imageUrl;
      return <Link className="public-project-card" key={project.id} href={`/projects/${project.id}/${project.shots.length ? "storyboard" : "setup"}`}>
        <div className="public-project-thumbnail">{image
          // eslint-disable-next-line @next/next/no-img-element -- visibility is checked by the project-scoped media route
          ? <img loading="lazy" decoding="async" src={withImageVariant(image, "thumb")} alt="" /> : <span>{project.title.slice(0, 12)}</span>}</div>
        <div><span className="chip">{project.style}</span><h3>{project.title}</h3><p>{project.text.slice(0, 80) || "查看制作过程"}</p><span className="muted">{project.shots.length} 个分镜 · {project.videoUrl ? "已成片" : "创作中"}</span></div>
      </Link>;
    })}</div> : <div className="creative-square-empty"><h3>第一份灵感，等你来分享</h3><p>在“我的项目”中选择“公开到广场”，让更多人看见你的创作。</p><Link className="link-button" href="/public/projects">逛逛创作广场 →</Link></div>}
  </section>;
}
