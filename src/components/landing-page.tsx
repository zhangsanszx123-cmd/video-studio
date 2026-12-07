"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import SiteHeader from "./site-header";
import { withImageVariant } from "@/lib/image-variant";
import "./landing-page.css";

export type LandingPreview = {
  id: string;
  title: string;
  style: string;
  shots: { id: number; imageUrl: string; narration: string; number: number }[];
  shotCount: number;
};

const steps = [
  { icon: "script", title: "文案设定", text: "写下故事，选定视频风格。" },
  { icon: "image", title: "分镜制作", text: "拆解镜头，让文字有画面。" },
  { icon: "video", title: "合成导出", text: "配音、字幕与剪辑，一起完成。" },
  { icon: "cover", title: "封面发布", text: "做好封面，把作品分享出去。" },
] as const;

function Icon({ name }: { name: "script" | "image" | "video" | "cover" | "arrow" }) {
  const paths = {
    script: "M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7M9 16h5",
    image: "M3 4h18v16H3V4Zm0 12 6-6 5 5 3-3 4 4M16 8h.01",
    video: "M3 4h18v16H3V4Zm6 4 7 4-7 4V8Z",
    cover: "M4 3h16v18H4V3Zm0 13 6-6 10 9M14 7h3",
    arrow: "M4 12h16m-6-6 6 6-6 6",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function StoryboardPreview({ project }: { project: LandingPreview }) {
  const [active, setActive] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const shot = project.shots[active] ?? project.shots[0];
  const href = `/projects/${project.id}/storyboard`;
  const failed = (url: string) => setFailedImages(previous => previous.includes(url) ? previous : [...previous, url]);

  return <div className="lp-storyboard" aria-label="公开作品分镜预览">
    <div className="lp-storyboard-heading"><span>分镜预览</span><span aria-live="polite">{String(shot.number).padStart(2, "0")} / {String(project.shotCount).padStart(2, "0")}</span></div>
    <Link className="lp-storyboard-stage" href={href} aria-label={`查看《${project.title}》的创作过程`}>
      {failedImages.includes(shot.imageUrl) ? <span className="lp-image-unavailable">分镜图片暂不可用</span>
        // eslint-disable-next-line @next/next/no-img-element -- public media routes recheck visibility; reserve the image area in CSS
        : <img key={shot.imageUrl} src={withImageVariant(shot.imageUrl, "preview")} alt={`分镜 ${shot.number}：${shot.narration}`} fetchPriority="high" decoding="async" onError={() => failed(shot.imageUrl)} />}
      <span className="lp-view-process"><Icon name="arrow" />查看创作过程</span>
    </Link>
    <div className="lp-storyboard-caption"><span className="chip">{project.style}</span><Link href={href}>{project.title}</Link></div>
    <div className="lp-shot-list" aria-label="选择预览分镜">
      {project.shots.map((item, index) => <button key={item.id} type="button" aria-pressed={index === active} aria-label={`查看分镜 ${item.number}：${item.narration}`} onClick={() => setActive(index)}>
        {failedImages.includes(item.imageUrl) ? <span className="lp-thumb-unavailable">分镜 {item.number}</span>
          // eslint-disable-next-line @next/next/no-img-element -- project-scoped media checks access on every request
          : <img src={withImageVariant(item.imageUrl, "thumb")} alt="" loading="lazy" decoding="async" onError={() => failed(item.imageUrl)} />}
        <span className="lp-shot-number">{String(item.number).padStart(2, "0")}</span>
      </button>)}
    </div>
  </div>;
}

function PreviewPlaceholder() {
  return <div className="lp-storyboard lp-preview-empty">
    <div className="lp-storyboard-heading"><span>从文字到画面</span><span>创作示意</span></div>
    <div className="lp-manuscript"><Icon name="script" /><span>每个故事，都从一句话开始。</span><p>写下你想讲的故事，<br />接下来的画面，交给灵感。</p></div>
    <div className="lp-empty-stages"><span>一段文案</span><Icon name="arrow" /><span>一组分镜</span><Icon name="arrow" /><span>一条作品</span></div>
  </div>;
}

export default function LandingPage({ showcase, preview, signedIn = false, createAction, feedback, children }: {
  showcase?: ReactNode;
  preview?: LandingPreview;
  signedIn?: boolean;
  createAction?: ReactNode;
  feedback?: ReactNode;
  children?: ReactNode;
}) {
  return <div className="lp">
    <SiteHeader signedIn={signedIn} />
    <main>
      <section className="lp-hero lp-container" aria-labelledby="landing-title">
        <div className="lp-hero-copy">
          <p className="lp-intro"><span aria-hidden="true" />让故事，从文字开始</p>
          <h1 id="landing-title">让你的文案，<br /><span>有画面，有声音。</span></h1>
          <p className="lp-description">写下想法或挑选热榜选题，AI 自动完成<br />分镜、画面、配音、字幕与音效。</p>
          <div className="lp-hero-actions">{createAction ?? <Link href="/login" className="button primary large">开始创作<Icon name="arrow" /></Link>}<Link href="/public/projects" className="button secondary large">浏览创作广场</Link></div>
          {feedback}
          <p className="lp-hero-notes">项目自动保存<span aria-hidden="true">·</span>支持横竖屏</p>
        </div>
        <div className="lp-preview-wrap">{preview ? <StoryboardPreview key={preview.id} project={preview} /> : <PreviewPlaceholder />}</div>
      </section>
      <section className="lp-workflow lp-container" aria-label="视频创作的四个步骤">
        <ol>{steps.map((step, index) => <li key={step.title}>
          <Icon name={step.icon} /><div><h2><span>{String(index + 1).padStart(2, "0")}</span>{step.title}</h2><p>{step.text}</p></div>
        </li>)}</ol>
      </section>
      {children}
      {showcase}
    </main>
    <footer className="lp-footer lp-container"><Link href="/" aria-label="映刻首页">映刻</Link><span>让想法有画面，让故事被看见。</span><Link href="/public/projects">创作广场</Link></footer>
  </div>;
}
