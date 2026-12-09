"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import CoverPanel from "@/components/cover-panel";
import DouyinPublishAction from "@/components/douyin-publish-action";
import { useProject } from "@/components/project-provider";
import PublishCopyPanel from "@/components/publish-copy";
import { useImageTasks } from "@/lib/client";

export default function Publish() {
  const { project, save, saveState, locked, readOnly, publicSnapshot } = useProject(); const router = useRouter();
  const [notice, setNotice] = useState("");
  async function navigate(path: string) {
    try { await save(); router.push(readOnly && path === "/projects" ? "/public/projects" : path); }
    catch { setNotice("保存失败，请重试。"); }
  }
  const taskIds = [...Object.values(project.tasks), ...Object.values(project.covers?.tasks ?? {}).filter((id): id is string => !!id)];
  const { states } = useImageTasks(taskIds, readOnly ? project.id : undefined, publicSnapshot?.states);
  if (!project.shots.length) return <div className="page"><div className="empty-state"><h2>还没有分镜</h2><p>先拆分分镜并生成画面，再来做封面和发布文案。</p><button className="button primary" onClick={() => router.push(`/projects/${project.id}/storyboard`)}>去做分镜</button></div></div>;
  return <div className="page publish-workbench">
    <div className="page-head setup-heading"><span className="setup-step-mark" aria-hidden="true">04</span><h1>封面<span className="setup-title-join">与</span><span className="setup-title-accent">发布</span></h1><p>准备好封面和文案，让故事被看见。</p></div>
    {notice && <div className="banner is-error" role="alert"><span>{notice}</span><button className="link-button" onClick={() => setNotice("")}>关闭</button></div>}
    <div className="publish-layout">
      <CoverPanel states={states} />
      <PublishCopyPanel />
    </div>
    <footer className="publish-footer"><button className="button ghost publish-footer-back" disabled={locked} onClick={() => navigate(`/projects/${project.id}/export`)}><span aria-hidden="true">←</span> 上一步：合成导出</button>
      <div className="publish-footer-meta"><span className={`setup-save is-${saveState}`} role="status"><span aria-hidden="true">{saveState === "saved" ? "✓" : saveState === "failed" ? "!" : "·"}</span>{{ saved: "已保存", dirty: "有未保存的修改", saving: "保存中…", failed: "保存失败" }[saveState]}</span><span>{project.config.platform || "抖音"} · 封面与发布文案</span></div>
      <button className="button secondary large publish-footer-save" disabled={locked} onClick={() => navigate("/projects")}>保存并返回项目 <span aria-hidden="true">→</span></button>
      {!readOnly && <DouyinPublishAction key={project.id} />}
    </footer>
  </div>;
}
