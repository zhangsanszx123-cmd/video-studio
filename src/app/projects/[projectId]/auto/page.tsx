"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useProject } from "@/components/project-provider";
import { automaticStages, runAutomaticProduction, type AutomaticProgress } from "@/lib/automatic-production";
import { api, message } from "@/lib/client";
import { checkScript } from "@/lib/script-check";
import type { Project } from "@/lib/projects";

export default function AutomaticPage() {
  const { project, getCurrentProject, update, save, locked, setLocked, readOnly } = useProject();
  const router = useRouter();
  const active = useRef<AbortController | null>(null);
  const script = useRef<HTMLTextAreaElement>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<AutomaticProgress>();
  const [error, setError] = useState("");
  const [scriptError, setScriptError] = useState("");
  const base = `/projects/${project.id}`;
  const workbench = project.finalVideoId ? "export" : project.shots.length ? "storyboard" : "setup";
  const started = project.shots.length > 0;
  const report = checkScript(project.text, project.config.platform, project.config.speechSpeed);

  useEffect(() => () => {
    if (active.current) {
      active.current.abort();
      setLocked(false);
    }
  }, [setLocked]);

  async function run(automatic: boolean) {
    if (active.current || locked || readOnly || project.generationMode !== "automatic") return;
    if (automatic && !report.chars) {
      setScriptError("请先粘贴或输入口播文案。");
      script.current?.focus();
      return;
    }
    if (automatic && !window.confirm(started
      ? "继续生成剩余内容？缺失的素材可能产生费用，已有生图任务会继续查询原任务。"
      : "开始全自动生成？分镜、分镜画面、配音、发布文案和两张封面会调用付费服务。")) return;
    const controller = new AbortController();
    active.current = controller;
    setLocked(true);
    setRunning(true);
    setError("");
    setProgress(undefined);
    try {
      async function execute() {
        await save();
        const saved = await api<Project>(`/api/projects/${project.id}`, { timeout: 30_000 });
        if (saved.generationMode !== "automatic" || saved.revision !== getCurrentProject().revision) {
          throw new Error("项目已在其他窗口更新，请刷新后继续。");
        }
        controller.signal.throwIfAborted();
        if (automatic) {
          await runAutomaticProduction({
            getProject: getCurrentProject,
            checkpoint: async patch => { update(patch); await save(); },
            report: setProgress,
            signal: controller.signal,
          });
        }
        controller.signal.throwIfAborted();
        const current = getCurrentProject();
        const step = automatic ? 4 : current.finalVideoId ? 3 : current.shots.length ? 2 : 1;
        update({ generationMode: null, step });
        try { await save(); }
        catch (error) { update({ generationMode: "automatic", step: current.step }); throw error; }
        router.replace(`${base}/${automatic ? "publish" : workbench}`);
      }
      if (navigator.locks) {
        await navigator.locks.request(`yingke-automatic:${project.id}`, { ifAvailable: true }, async lock => {
          if (!lock) throw new Error("这个项目正在另一个窗口处理，请返回原窗口。");
          await execute();
        });
      } else {
        await execute();
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error, "生成中断，请继续生成。"));
    } finally {
      active.current = null;
      setRunning(false);
      setLocked(false);
    }
  }

  if (readOnly || (!running && project.generationMode !== "automatic")) {
    return <div className="empty-state"><Link className="button primary" href={`${base}/${project.step === 4 ? "publish" : workbench}`}>打开分步工作台</Link></div>;
  }

  const currentStage = progress ? automaticStages.indexOf(progress.stage) : -1;
  return <div className="page setup-page automatic-page">
    <header className="page-head setup-heading"><h1>全自动<span className="setup-title-accent">生成</span></h1><p>粘贴口播文案，使用新项目默认配置制作成片、封面和发布文案。</p></header>
    <div className="setup-layout">
      <section className="surface script-editor" aria-label="口播文案">
        <header className="script-toolbar"><label htmlFor="automatic-script">口播文案</label><span className="script-preserve">逐字保留原文</span></header>
        <div className="script-writing-area">
          <textarea ref={script} id="automatic-script" className="script-textarea" maxLength={10000} value={project.text} readOnly={started || running} aria-invalid={!!scriptError} aria-describedby={scriptError ? "automatic-script-error" : undefined} onChange={e => { update({ text: e.target.value }); setScriptError(""); }} placeholder="在这里粘贴或写下你的口播文案…" />
          <div className="script-meta"><span>{report.chars.toLocaleString()} 字</span><span>预计 {Math.round(report.seconds)} 秒</span><span>{project.text.length.toLocaleString()} / 10,000</span></div>
        </div>
        {scriptError && <p id="automatic-script-error" className="field-error" role="alert">{scriptError}</p>}
      </section>
      <section className="surface setup-settings runner" aria-labelledby="automatic-progress">
        <h2 id="automatic-progress">制作流程</h2>
        <ol className="runner-steps" aria-label="制作阶段">{automaticStages.map((stage, index) =>
          <li key={stage} className={index < currentStage ? "is-done" : ""} aria-current={index === currentStage ? "step" : undefined}>
            <span className="dot" aria-hidden>{index < currentStage ? "✓" : index + 1}</span><strong>{stage}</strong>
            {index === currentStage && <span className="muted">{running ? "进行中" : "已暂停"}</span>}
          </li>
        )}</ol>
        {running && <div className="runner-progress" role="status">
          <p>{progress ? [progress.stage, progress.detail].filter(Boolean).join(" · ") : "正在保存项目…"}</p>
          <progress max={100} value={progress?.value} aria-label="当前阶段进度" />
        </div>}
        {error && <div className="field-error" role="alert"><p>{error}</p>{error.includes("VOLCENGINE_TTS_API_KEY") && <Link className="button secondary" href="/local/settings">打开本地 API 配置</Link>}</div>}
        <p className="field-note">生成期间请保留此页面。已保存的进度可以继续，完成后可在工作台预览、下载和确认发布。</p>
      </section>
    </div>
    <footer className="setup-actions"><div className="setup-actions-inner">
      <button className="button ghost" disabled={running || locked} onClick={() => run(false)}>切换到分步制作</button>
      <span className="setup-summary">默认制作配置 · 生成服务按用量计费</span>
      <button className="button primary large" disabled={running || locked} onClick={() => run(true)}>
        {running ? "正在处理…" : started || error ? "继续生成" : "开始全自动生成"}
      </button>
    </div></footer>
  </div>;
}
