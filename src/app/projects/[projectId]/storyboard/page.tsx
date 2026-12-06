"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/project-provider";
import ShotCard from "@/components/shot-card";
import ProductionRunner, { imagePayload, shotsNeedingImages } from "@/components/production-runner";
import VideoPreview from "@/components/video-preview";
import { api, imageDone, message, streamStoryboard, useImageTasks, type StoryboardProgress } from "@/lib/client";
import type { Shot } from "@/lib/contracts";
import type { StoryMeta } from "@/lib/contracts";
import { plainText } from "@/lib/storyboard";
import { previewProps } from "@/lib/preview";
import { packOf } from "@/lib/style-packs";
import { charsPerSecond, normalizeSpeed, SPEECH_SPEED } from "@/lib/script-check";

export default function Storyboard() {
  const { project, update, save, locked, setLocked } = useProject(); const router = useRouter();
  const [splitting, setSplitting] = useState(false), [submitting, setSubmitting] = useState<number[]>([]), [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<Shot | null>(null), [zoom, setZoom] = useState(""), [progress, setProgress] = useState<StoryboardProgress | null>(null);
  const { states } = useImageTasks(Object.values(project.tasks));
  const busy = locked || splitting;
  useEffect(() => { setLocked(splitting); return () => setLocked(false); }, [splitting, setLocked]);
  const firstTask = project.tasks[project.shots[0]?.id];
  const firstUrl = firstTask ? states[firstTask]?.url : undefined;
  useEffect(() => { if (firstUrl && !project.coverUrl) update({ coverUrl: firstUrl }); }, [firstUrl, project.coverUrl, update]);

  async function split() {
    if (busy) return;
    if (project.shots.length && !window.confirm("重新拆分会替换当前全部分镜和画面，确定继续？")) return;
    setSplitting(true); setNotice(""); setProgress(null);
    try {
      const data = await streamStoryboard<{ shots: Shot[]; meta: StoryMeta; repairedShots?: number[] }>({ text: project.text, ...project.config }, setProgress);
      update({ shots: data.shots, meta: data.meta, tasks: {}, staleImages: [], speechStale: true, coverUrl: "", finalVideoId: "", step: 2 });
      const repaired = data.repairedShots?.length ? `模型旁白与原文有出入，镜头 ${data.repairedShots.join("、")} 已按原文自动修正，请检查这些镜头的画面描述是否仍然匹配。` : "";
      setNotice(`已拆成 ${data.shots.length} 个镜头，可逐镜修改，或直接点右侧“一键生成成片”。${repaired}`);
    } catch (e) { setNotice(message(e, "拆分分镜失败。")); }
    finally { setSplitting(false); setProgress(null); }
  }
  async function generate(targets: Shot[]) {
    if (!targets.length) { setNotice("每个镜头都已有画面。要重做某一镜，点它的“重新生成画面”。"); return; }
    setSubmitting(ids => [...ids, ...targets.map(s => s.id)]); setNotice("");
    try {
      for (const shot of targets) {
        const { id } = await api<{ id: string }>("/api/images", { json: imagePayload(project, shot), timeout: 180_000 });
        // Merge into the latest project, so overlapping generate() calls never overwrite each other's paid task ids.
        update(p => ({ tasks: { ...p.tasks, [shot.id]: id }, staleImages: (p.staleImages || []).filter(n => n !== shot.id) }));
      }
    } catch (e) { setNotice(message(e, "提交生图失败。")); }
    finally { setSubmitting(ids => ids.filter(id => !targets.some(s => s.id === id))); }
  }

  // Editing helpers keep derived flags honest: narration edits invalidate speech, prompt edits invalidate images.
  function setShots(shots: Shot[], extra: Partial<typeof project> = {}) {
    const narrationChanged = shots.map(s => s.narration).join("") !== project.shots.map(s => s.narration).join("");
    update({ shots, ...(narrationChanged ? { speechStale: true } : {}), ...extra });
  }
  function change(id: number, patch: Partial<Shot>) {
    const shots = project.shots.map(s => s.id === id ? { ...s, ...patch } : s);
    const visual = ("imagePrompt" in patch || "shotType" in patch) && project.tasks[id];
    setShots(shots, visual ? { staleImages: [...new Set([...(project.staleImages || []), id])] } : {});
  }
  function move(index: number, delta: -1 | 1) { const shots = [...project.shots]; [shots[index], shots[index + delta]] = [shots[index + delta], shots[index]]; setShots(shots); }
  function merge(index: number) {
    const a = project.shots[index], b = project.shots[index + 1];
    const merged: Shot = { ...a, narration: a.narration + b.narration, keywords: [...new Set([...a.keywords, ...b.keywords])].slice(0, 3), emphasis: a.emphasis || b.emphasis };
    const tasks = { ...project.tasks }; delete tasks[b.id];
    setShots(project.shots.flatMap((s, i) => i === index ? [merged] : i === index + 1 ? [] : [s]), { tasks, staleImages: (project.staleImages || []).filter(n => n !== b.id) });
  }
  function splitAt(index: number, at: number) {
    const shot = project.shots[index];
    const head = shot.narration.slice(0, at), tail = shot.narration.slice(at);
    if (!head.trim() || !tail.trim()) { setNotice("把光标放在旁白中间要断开的位置，再点“拆分”。"); return; }
    const id = Math.max(...project.shots.map(s => s.id)) + 1;
    const emphasisIn = (part: string) => shot.emphasis && part.includes(shot.emphasis) ? shot.emphasis : undefined;
    const second: Shot = { ...shot, id, narration: tail, keywords: shot.keywords.filter(k => tail.includes(k)), transition: "cut", emphasis: emphasisIn(tail) };
    setShots(project.shots.flatMap((s, i) => i === index ? [{ ...shot, narration: head, keywords: shot.keywords.filter(k => head.includes(k)), emphasis: emphasisIn(head) }, second] : [s]));
    setNotice(`已拆出新镜头 ${index + 2}，它还没有画面。`);
  }
  function remove(index: number) {
    const shot = project.shots[index];
    if (!window.confirm(`删除分镜 ${index + 1}？它的旁白也会从成片中去掉。`)) return;
    const tasks = { ...project.tasks }; delete tasks[shot.id];
    setShots(project.shots.filter((_, i) => i !== index), { tasks });
  }
  function exportShots() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ name: project.name, meta: project.meta, config: project.config, shots: project.shots }, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "storyboard.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const meta = project.meta, setMeta = (patch: Partial<StoryMeta>) => update({ meta: { ...meta, ...patch } });
  const drift = project.shots.length > 0 && plainText(project.shots.map(s => s.narration).join("")) !== plainText(project.text);
  const speed = normalizeSpeed(project.config.speechSpeed);
  // A new speed only takes effect with new speech, so existing speech is marked for regeneration.
  const setSpeed = (value: number) => update(p => ({ config: { ...p.config, speechSpeed: normalizeSpeed(value) }, ...(p.speechId ? { speechStale: true } : {}) }));
  const seconds = project.shots.map(s => Math.max(1, plainText(s.narration).length / charsPerSecond(speed)));
  const total = seconds.reduce((a, b) => a + b, 0);
  const missing = shotsNeedingImages(project, states);
  const pack = packOf(project.config.style);

  return <div className="page">
    <div className="page-head">
      <div><h1>分镜</h1><p>{project.shots.length ? `${project.shots.length} 个镜头，约 ${Math.round(total)} 秒。改旁白、景别、运镜和关键词，右侧一键出片。` : "把文案拆成有节奏的镜头：开头钩子、冲突、反转、金句、引导。"}</p></div>
      <div className="head-actions">
        <label className="field speed-control"><span>配音语速 <output>{speed.toFixed(2)}x</output></span><input type="range" min={SPEECH_SPEED.min} max={SPEECH_SPEED.max} step={SPEECH_SPEED.step} value={speed} disabled={busy} onChange={e => setSpeed(Number(e.target.value))} aria-label="配音语速" /></label>
        {!!project.shots.length && <><button className="button ghost" onClick={exportShots}>导出分镜 JSON</button><button className="button secondary" disabled={busy || !missing.length} onClick={() => generate(missing)}>{missing.length ? `生成缺少的 ${missing.length} 张画面` : "画面已齐"}</button></>}
        <button className={`button ${project.shots.length ? "ghost" : "primary large"}`} disabled={busy || !project.text.trim()} onClick={split}>{splitting ? "正在拆分…" : project.shots.length ? "重新拆分" : "拆分分镜"}</button>
      </div>
    </div>
    {notice && <div className="banner" role="status">{notice}</div>}
    {drift && <div className="banner is-warn" role="status">分镜旁白和第一步的原文不一致。成片按分镜旁白配音；如果是误改，可以重新拆分。</div>}
    {splitting && <div className="split-progress surface" role="status">
      <div><strong>{progress?.stage || "正在连接模型"}</strong><span className="muted">{progress?.shots ? `已写出 ${progress.shots} / 约 ${progress.targetShots} 个镜头` : progress?.targetShots ? `目标约 ${progress.targetShots} 个镜头` : ""}{progress?.chars ? ` · ${progress.chars} 字` : ""}</span></div>
      <progress max={Math.max(1, progress?.targetShots || 1)} value={progress?.shots ? Math.min(progress.shots, progress.targetShots) : undefined} aria-label="分镜生成进度" />
    </div>}
    {splitting && !project.shots.length && <div className="shot-list" aria-busy>{[0, 1, 2].map(i => <div key={i} className="shot-card skeleton" />)}</div>}
    {project.shots.length ? <div className="board-layout">
      <div className="board-main">
        <section className="surface story-meta" aria-label="标题与包装">
          <label className="field"><span>视频标题（顶部标题条）</span><input className="input" maxLength={30} value={meta.title} disabled={busy} onChange={e => setMeta({ title: e.target.value })} /></label>
          <label className="field"><span>开头钩子大字（前 2 秒）</span><input className="input" maxLength={14} value={meta.hook} disabled={busy} onChange={e => setMeta({ hook: e.target.value })} /></label>
          <label className="field"><span>封面大字</span><input className="input" maxLength={12} value={meta.coverText} disabled={busy} onChange={e => setMeta({ coverText: e.target.value })} /></label>
          <label className="field wide"><span>统一视觉设定：主角外貌、服装、场景、色调。每张图都会带上，人物前后更一致</span><textarea className="input" rows={2} maxLength={1500} value={meta.visualBible} disabled={busy} onChange={e => setMeta({ visualBible: e.target.value })} /></label>
        </section>
        <nav className="filmstrip" aria-label="镜头时间线">{project.shots.map((s, i) => {
          const state = states[project.tasks[s.id]];
          return <a key={s.id} href={`#shot-${s.id}`} style={{ flexGrow: seconds[i] }} className={`film-frame ${imageDone(state) ? "has-image" : ""}`} title={s.narration}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
            {imageDone(state) && <img src={state!.url} alt="" />}
            <span>{i + 1}</span><small>{seconds[i].toFixed(1)}s</small>
          </a>;
        })}</nav>
        <div className="shot-list">{project.shots.map((s, i) => <ShotCard key={s.id} shot={s} index={i} count={project.shots.length} ratio={project.config.ratio}
          image={states[project.tasks[s.id]]} hasTask={!!project.tasks[s.id]} stale={!!project.staleImages?.includes(s.id)} submitting={submitting.includes(s.id)} disabled={busy}
          onChange={patch => change(s.id, patch)} onMove={d => move(i, d)} onMerge={() => merge(i)} onSplit={at => splitAt(i, at)} onDelete={() => remove(i)}
          onGenerate={() => generate([s])} onPreview={() => setPreview(s)} onZoom={setZoom} speed={speed} pack={pack} />)}</div>
      </div>
      <aside className="board-side"><ProductionRunner states={states} /></aside>
    </div> : !splitting && <div className="empty-state"><h2>还没有分镜</h2><p>点“拆分分镜”，按{project.config.platform}的{project.config.genre}类爆款结构编排镜头。旁白逐字保留原文。</p></div>}
    <div className="page-actions"><button className="button ghost" disabled={busy} onClick={() => router.push(`/projects/${project.id}/setup`)}>上一步：文案</button><button className="button primary large" disabled={busy || !project.shots.length} onClick={async () => { try { update({ step: 3 }); await save(); router.push(`/projects/${project.id}/export`); } catch { setNotice("保存失败，请重试。"); } }}>下一步：成片与导出</button></div>
    {preview && <div className="modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) setPreview(null); }}><div className="modal preview-modal" role="dialog" aria-modal="true" aria-label="单镜预览">
      <header className="modal-head"><h2>分镜 {project.shots.findIndex(s => s.id === preview.id) + 1} 预览</h2><button className="button ghost" onClick={() => setPreview(null)}>关闭</button></header>
      <VideoPreview autoPlay props={previewProps(project, states, { shots: [project.shots.find(s => s.id === preview.id) || preview], hook: false, endCard: false })} />
      <p className="field-note">按约 {charsPerSecond(speed).toFixed(1)} 字/秒（语速 {speed.toFixed(2)}x）估算时长，不带配音。整片预览请到下一步。</p>
    </div></div>}
    {zoom && <div className="modal-backdrop" role="presentation" onClick={() => setZoom("")}><div className="lightbox" role="dialog" aria-modal="true" aria-label="画面大图">
      {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
      <img src={zoom} alt="分镜画面大图" /><button className="button ghost" onClick={() => setZoom("")}>关闭</button>
    </div></div>}
  </div>;
}
