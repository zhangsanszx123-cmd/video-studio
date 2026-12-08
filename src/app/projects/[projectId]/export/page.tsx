"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/project-provider";
import ProductionRunner from "@/components/production-runner";
import RenderSettings from "@/components/render-settings";
import VideoPreview from "@/components/video-preview";
import { generateSpeech, message, useImageTasks, type Job } from "@/lib/client";
import { renderSignature } from "@/lib/render-signature";
import { MAX_NARRATION_VOLUME, normalizeNarrationVolume } from "@/lib/audio-volume";
import { previewProps } from "@/lib/preview";
import { normalizeSpeed } from "@/lib/script-check";
import { packOf } from "@/lib/style-packs";
import type { SpeechAsset } from "@/lib/speech-assets";
import { wordsFromCaptions } from "@/lib/timeline";
import type { TimedWord } from "@/lib/subtitles";

type Speech = { id: string; words: TimedWord[]; seconds: number };
function audioSeconds(url: string) {
  return new Promise<number>(resolve => { const a = new Audio(); a.preload = "metadata"; a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => resolve(0); a.src = url; });
}

export default function Export() {
  const { project, update, save, saveState, locked, setLocked, readOnly, publicSnapshot } = useProject(); const router = useRouter();
  const { states } = useImageTasks(Object.values(project.tasks), readOnly ? project.id : undefined, publicSnapshot?.states);
  const [speech, setSpeech] = useState<Speech | null>(null), [voicing, setVoicing] = useState(false), [notice, setNotice] = useState("");
  const [job, setJob] = useState<Job | null>(() => publicSnapshot?.job ?? null);
  const [selection, setSelection] = useState<{ signature: string; jobId?: string; mode: "live" | "final" } | null>(null);
  const speechId = project.speechStale ? undefined : project.speechId;
  const signature = renderSignature(project);
  const completed = !!job && job.id === project.finalVideoId && job.status === "completed" && !!job.url;
  const current = completed && job.signature === signature && !project.speechStale && !project.staleImages?.length;
  const checkingFinal = !!project.finalVideoId && (!job || job.id !== project.finalVideoId) && selection?.mode !== "live";
  const mode = selection?.signature === signature && selection.jobId === job?.id ? selection.mode : (current || (readOnly && completed)) ? "final" : "live";
  const showFinal = completed && mode === "final";
  useEffect(() => {
    if (!speechId || showFinal || checkingFinal) return;
    let cancelled = false;
    (async () => {
      const response = await fetch(readOnly ? `/api/public/projects/${project.id}/data/speech` : `/api/speech/${speechId}?format=json`, { cache: "no-store" });
      if (!response.ok) return;
      const asset: SpeechAsset = await response.json();
      const seconds = await audioSeconds(readOnly ? `/api/public/projects/${project.id}/media/speech` : `/api/speech/${speechId}`);
      if (!cancelled) setSpeech({ id: speechId, words: asset.words?.length ? asset.words : wordsFromCaptions(asset.captions), seconds });
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [speechId, readOnly, project.id, showFinal, checkingFinal]);
  useEffect(() => { setLocked(voicing); return () => setLocked(false); }, [voicing, setLocked]);
  async function voice() {
    if (readOnly) return;
    if (!window.confirm(`生成配音会调用付费的配音服务（约 ${project.shots.map(s => s.narration).join("").length} 字，语速 ${normalizeSpeed(project.config.speechSpeed).toFixed(2)}x），继续？`)) return;
    setVoicing(true); setNotice("");
    try { const id = await generateSpeech(project.shots.map(s => s.narration).join("").trim(), project.config.speechSpeed); update({ speechId: id, speechStale: false }); setNotice("配音已生成，预览已切换为真实配音和卡点。"); }
    catch (e) { setNotice(message(e, "生成配音失败。")); }
    finally { setVoicing(false); }
  }
  const live = speech && speech.id === speechId ? speech : undefined;
  if (!project.shots.length) return <div className="page"><div className="empty-state"><h2>还没有分镜</h2><p>先在上一步拆分分镜，再回来合成。</p><button className="button primary" onClick={() => router.push(`/projects/${project.id}/storyboard`)}>去做分镜</button></div></div>;
  const props = previewProps(project, states, { speech: live, publicProjectId: readOnly ? project.id : undefined });
  const vertical = (showFinal ? job.ratio : props.ratio) === "9:16";
  const choose = (mode: "live" | "final") => setSelection({ signature, jobId: job?.id, mode });
  async function navigate(step: "storyboard" | "publish") {
    try { await save(); router.push(`/projects/${project.id}/${step}`); }
    catch { setNotice("保存失败，请重试。"); }
  }
  return <div className={`page export-workbench ${vertical ? "is-vertical" : "is-wide"}`}>
    <div className="page-head setup-heading">
      <span className="setup-step-mark" aria-hidden="true">03</span><h1>合成<span className="setup-title-accent">导出</span></h1><p>让每个镜头连成故事。</p>
    </div>
    {notice && <div className="banner" role="status"><span>{notice}</span><button type="button" className="link-button" onClick={() => setNotice("")} aria-label="关闭提示">关闭</button></div>}
    <div className="export-workspace">
      <section className="export-main" aria-label="成片预览与导出">
        <div className="export-view-switch" role="group" aria-label="预览来源">
          <button type="button" aria-pressed={!showFinal} onClick={() => choose("live")}>实时预览</button>
          <span aria-hidden="true">/</span>
          <button type="button" aria-pressed={!!showFinal} disabled={!completed} onClick={() => choose("final")}>{completed && !current ? "上次成片" : "已生成成片"}{current && <span className="export-ready" aria-label="已就绪">✓</span>}</button>
          <span className="export-view-note">{showFinal ? current ? "成片已就绪" : "设置已变更，需重新出片" : live ? "真实配音 · 逐字卡点" : "估算时长 · 暂无配音"}</span>
        </div>
        <div className="export-player-stage">
          {showFinal ? <video key={job.id} className={`export-final-player ${vertical ? "is-vertical" : ""}`} controls playsInline preload="metadata" src={job.url} aria-label="已生成成片预览" />
            : checkingFinal ? <div className="empty-state" role="status"><p className="muted">正在加载成片状态…</p></div>
            : <VideoPreview props={props} />}
        </div>
        <ProductionRunner states={states} workbench resultCurrent={current} onJobChange={setJob} />
      </section>
      <aside className="export-settings-side" aria-label="成片设置">
        <RenderSettings tabbed value={project.render} pack={packOf(project.config.style)} disabled={locked} readOnly={readOnly} publicProjectId={readOnly ? project.id : undefined} onChange={patch => { choose("live"); update({ render: { ...project.render, ...patch } }); }} voiceControls={<section className="export-voice">
          <div className="sound-heading"><div className="sound-heading-label"><h3>旁白配音</h3><span className={`sound-status ${live ? "is-ready" : ""}`}>{voicing ? "生成中" : live ? "已就绪" : project.speechStale ? "需更新" : "未生成"}</span></div><button className="button secondary" disabled={locked || voicing || readOnly} onClick={voice}>{voicing ? "生成中…" : live ? "重新生成配音" : "生成配音"}</button></div>
          {project.speechStale && <p className="field-note">旁白或语速已修改，请更新配音。</p>}
          <label className="field sound-volume"><span>配音音量 <output>{Math.round(normalizeNarrationVolume(project.render.narrationVolume) * 100)}%</output></span><input aria-label="配音音量" type="range" min={0} max={MAX_NARRATION_VOLUME * 100} value={Math.round(normalizeNarrationVolume(project.render.narrationVolume) * 100)} disabled={locked || readOnly} onChange={e => { choose("live"); update({ render: { ...project.render, narrationVolume: Number(e.target.value) / 100 } }); }} /></label>
        </section>} />
      </aside>
    </div>
    <footer className="export-footer">
      <button className="button ghost" disabled={locked} onClick={() => navigate("storyboard")}><span aria-hidden="true">←</span> 上一步：分镜制作</button>
      <div className="export-footer-meta"><span className={`setup-save is-${saveState}`} role="status"><span aria-hidden="true">{saveState === "saved" ? "✓" : saveState === "failed" ? "!" : "·"}</span>{{ saved: "已保存", dirty: "有未保存的修改", saving: "保存中…", failed: "保存失败" }[saveState]}</span><span>{project.config.ratio === "16:9" ? "横屏" : "竖屏"} {project.config.ratio} · {Math.round(showFinal && job.seconds ? job.seconds : props.durationInFrames / 30)} 秒</span></div>
      <button className="button secondary large" disabled={locked} onClick={() => navigate("publish")}>下一步：封面与发布 <span aria-hidden="true">→</span></button>
    </footer>
  </div>;
}
