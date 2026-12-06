"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/project-provider";
import ProductionRunner from "@/components/production-runner";
import RenderSettings from "@/components/render-settings";
import VideoPreview from "@/components/video-preview";
import { generateSpeech, message, useImageTasks } from "@/lib/client";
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
  const { project, update, save, locked, setLocked } = useProject(); const router = useRouter();
  const { states } = useImageTasks(Object.values(project.tasks));
  const [speech, setSpeech] = useState<Speech | null>(null), [voicing, setVoicing] = useState(false), [notice, setNotice] = useState("");
  const speechId = project.speechStale ? undefined : project.speechId;
  useEffect(() => {
    if (!speechId) return;
    let cancelled = false;
    (async () => {
      const response = await fetch(`/api/speech/${speechId}?format=json`, { cache: "no-store" });
      if (!response.ok) return;
      const asset: SpeechAsset = await response.json();
      const seconds = await audioSeconds(`/api/speech/${speechId}`);
      if (!cancelled) setSpeech({ id: speechId, words: asset.words?.length ? asset.words : wordsFromCaptions(asset.captions), seconds });
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [speechId]);
  useEffect(() => { setLocked(voicing); return () => setLocked(false); }, [voicing, setLocked]);
  async function voice() {
    if (!window.confirm(`生成配音会调用付费的配音服务（约 ${project.shots.map(s => s.narration).join("").length} 字，语速 ${normalizeSpeed(project.config.speechSpeed).toFixed(2)}x），继续？`)) return;
    setVoicing(true); setNotice("");
    try { const id = await generateSpeech(project.shots.map(s => s.narration).join("").trim(), project.config.speechSpeed); update({ speechId: id, speechStale: false }); setNotice("配音已生成，预览已切换为真实配音和卡点。"); }
    catch (e) { setNotice(message(e, "生成配音失败。")); }
    finally { setVoicing(false); }
  }
  const live = speech && speech.id === speechId ? speech : undefined;
  if (!project.shots.length) return <div className="page"><div className="empty-state"><h2>还没有分镜</h2><p>先在上一步拆分分镜，再回来合成。</p><button className="button primary" onClick={() => router.push(`/projects/${project.id}/storyboard`)}>去做分镜</button></div></div>;
  return <div className="page">
    <div className="page-head"><div><h1>成片与导出</h1><p>左边是实时预览，改右边的字幕、音乐和包装会立刻生效，满意后再渲染。</p></div></div>
    {notice && <div className="banner" role="status">{notice}</div>}
    <div className="export-layout">
      <section className="preview-stage" aria-label="成片预览">
        <VideoPreview props={previewProps(project, states, { speech: live })} />
        <div className="preview-caption">
          {live ? <span className="chip status-ok">真实配音 · 逐句卡点</span> : <span className="chip status-warn">{project.speechStale ? "旁白或语速已改，预览按估算时长" : `还没有配音，预览按语速 ${normalizeSpeed(project.config.speechSpeed).toFixed(2)}x 估算`}</span>}
          <button className="button ghost" disabled={locked || voicing} onClick={voice}>{voicing ? "正在生成配音…" : live ? "重新生成配音" : "生成配音"}</button>
        </div>
      </section>
      <div className="export-side">
        <RenderSettings value={project.render} pack={packOf(project.config.style)} disabled={locked} onChange={patch => update({ render: { ...project.render, ...patch } })} />
        <ProductionRunner states={states} showResult />
      </div>
    </div>
    <div className="page-actions"><button className="button ghost" disabled={locked} onClick={() => router.push(`/projects/${project.id}/storyboard`)}>上一步：分镜</button><span className="muted">成片保存在本机 .local 目录。</span><button className="button primary large" disabled={locked} onClick={async () => { try { update({ step: 4 }); await save(); router.push(`/projects/${project.id}/publish`); } catch { setNotice("保存失败，请重试。"); } }}>下一步：封面与发布文案</button></div>
  </div>;
}
