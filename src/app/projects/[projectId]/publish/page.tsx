"use client";
import { useRouter } from "next/navigation";
import CoverPanel from "@/components/cover-panel";
import { useProject } from "@/components/project-provider";
import PublishCopyPanel from "@/components/publish-copy";
import { useImageTasks } from "@/lib/client";

export default function Publish() {
  const { project, locked } = useProject(); const router = useRouter();
  const { states } = useImageTasks(Object.values(project.tasks));
  if (!project.shots.length) return <div className="page"><div className="empty-state"><h2>还没有分镜</h2><p>先拆分分镜并生成画面，再来做封面和发布文案。</p><button className="button primary" onClick={() => router.push(`/projects/${project.id}/storyboard`)}>去做分镜</button></div></div>;
  return <div className="page">
    <div className="page-head"><div><h1>封面与发布</h1><p>生成抖音要求的 3:4 竖封面和 4:3 横封面，再写好标题、简介和话题标签，直接复制到发布页。</p></div></div>
    <div className="publish-layout">
      <CoverPanel states={states} />
      <PublishCopyPanel />
    </div>
    <div className="page-actions"><button className="button ghost" disabled={locked} onClick={() => router.push(`/projects/${project.id}/export`)}>上一步：成片与导出</button></div>
  </div>;
}
