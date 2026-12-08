"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/project-provider";
import ShotCard from "@/components/shot-card";
import ProductionRunner from "@/components/production-runner";
import { imagePayload, shotsNeedingImages } from "@/lib/image-production";
import VideoPreview from "@/components/video-preview";
import { api, imageDone, message, streamStoryboard, useImageTasks, type StoryboardProgress } from "@/lib/client";
import type { Shot } from "@/lib/contracts";
import type { StoryMeta } from "@/lib/contracts";
import { plainText } from "@/lib/storyboard";
import { normalizeStoryboardModel, storyboardModels } from "@/lib/storyboard-models";
import { previewProps } from "@/lib/preview";
import { packOf } from "@/lib/style-packs";
import { charsPerSecond, normalizeSpeed, SPEECH_SPEED } from "@/lib/script-check";
import { withImageVariant } from "@/lib/image-variant";

export default function Storyboard() {
  const { project, update, save, saveState, locked, setLocked, readOnly, publicSnapshot } = useProject(); const router = useRouter();
  const [splitting, setSplitting] = useState(false), [submitting, setSubmitting] = useState<number[]>([]), [notice, setNotice] = useState("");
  const generating = useRef(false);
  const settings = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLElement>(null);
  const [stripEdges, setStripEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const measure = () => setStripEdges({ start: element.scrollLeft <= 1, end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 1 });
    measure();
    element.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => { element.removeEventListener("scroll", measure); observer.disconnect(); };
  }, [project.shots.length]);
  function scrollStrip(direction: -1 | 1) {
    const element = strip.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * .75, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedIndex = Math.max(0, project.shots.findIndex(s => s.id === selectedId));
  const selected = project.shots[selectedIndex];
  useEffect(() => {
    const element = strip.current;
    const frame = element?.querySelector<HTMLElement>("[aria-current='true']");
    if (!element || !frame) return;
    const viewport = element.getBoundingClientRect();
    const selectedFrame = frame.getBoundingClientRect();
    element.scrollTo({
      left: element.scrollLeft + selectedFrame.left - viewport.left - (element.clientWidth - selectedFrame.width) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, [selectedId, selectedIndex]);
  const [preview, setPreview] = useState<Shot | null>(null), [zoom, setZoom] = useState(""), [progress, setProgress] = useState<StoryboardProgress | null>(null);
  const { states } = useImageTasks(Object.values(project.tasks), readOnly ? project.id : undefined, publicSnapshot?.states);
  const busy = locked || splitting || readOnly;
  useEffect(() => { setLocked(splitting); return () => setLocked(false); }, [splitting, setLocked]);
  const firstTask = project.tasks[project.shots[0]?.id];
  const firstUrl = firstTask ? states[firstTask]?.url : undefined;
  useEffect(() => { if (firstUrl && !project.coverUrl) update({ coverUrl: firstUrl }); }, [firstUrl, project.coverUrl, update]);

  async function split() {
    if (busy) return;
    if (project.shots.length && !window.confirm("重新拆分会替换当前全部分镜和画面，确定继续？")) return;
    setSplitting(true); setNotice(""); setProgress(null);
    try {
      const data = await streamStoryboard<{ shots: Shot[]; meta: StoryMeta; repairedShots?: number[] }>({ text: project.text, ...project.config, storyboardModel: normalizeStoryboardModel(project.config.storyboardModel) }, setProgress);
      update({ shots: data.shots, meta: data.meta, tasks: {}, staleImages: [], speechStale: true, coverUrl: "", finalVideoId: "", step: 2 });
      const repaired = data.repairedShots?.length ? `模型旁白与原文有出入，镜头 ${data.repairedShots.join("、")} 已按原文自动修正，请检查这些镜头的画面描述是否仍然匹配。` : "";
      setNotice(`已拆成 ${data.shots.length} 个镜头，可逐镜修改，或直接点底部“一键生成成片”。${repaired}`);
    } catch (e) { setNotice(message(e, "拆分分镜失败。")); }
    finally { setSplitting(false); setProgress(null); }
  }
  async function generate(targets: Shot[]) {
    if (generating.current || busy) return;
    if (!targets.length) { setNotice("每个镜头都已有画面。要重做某一镜，点它的“重新生成画面”。"); return; }
    if (!window.confirm(`将生成 ${targets.length} 张图片，服务商会计费。${targets.some(s => project.tasks[s.id]) ? "重新生成会再次计费，请先确认原任务状态。" : ""}确认继续？`)) return;
    generating.current = true; setLocked(true);
    setSubmitting(ids => [...ids, ...targets.map(s => s.id)]); setNotice("");
    try {
      await save();
      for (const shot of targets) {
        const { id } = await api<{ id: string }>("/api/images", { json: imagePayload(project, shot), timeout: 180_000 });
        // Merge into the latest project, so overlapping generate() calls never overwrite each other's paid task ids.
        update(p => ({ tasks: { ...p.tasks, [shot.id]: id }, staleImages: (p.staleImages || []).filter(n => n !== shot.id) }));
        await save();
      }
    } catch (e) { setNotice(message(e, "提交生图失败。")); }
    finally { generating.current = false; setLocked(false); setSubmitting([]); }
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
  function move(index: number, delta: -1 | 1) { setSelectedId(project.shots[index].id); const shots = [...project.shots]; [shots[index], shots[index + delta]] = [shots[index + delta], shots[index]]; setShots(shots); }
  function merge(index: number) {
    const a = project.shots[index], b = project.shots[index + 1];
    const merged: Shot = { ...a, narration: a.narration + b.narration, keywords: [...new Set([...a.keywords, ...b.keywords])].slice(0, 3), emphasis: a.emphasis || b.emphasis };
    const tasks = { ...project.tasks }; delete tasks[b.id];
    setShots(project.shots.flatMap((s, i) => i === index ? [merged] : i === index + 1 ? [] : [s]), { tasks, staleImages: (project.staleImages || []).filter(n => n !== b.id) });
  }
  function splitAt(index: number, at: number) {
    const shot = project.shots[index];
    if (project.shots.length >= 40) { setNotice("最多支持 40 个镜头，请先合并或删除其他镜头。"); return; }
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

  return <div className={`page storyboard-page ${project.shots.length ? "has-shots" : ""}`}>
    <div className="page-head setup-heading storyboard-heading">
      <span className="setup-step-mark" aria-hidden="true">02</span><h1>分镜<span className="setup-title-accent">制作</span></h1><p>专注每一个镜头。</p>
      <div className="head-actions"><button className="workbench-config-icon" aria-label="全片设定" title="全片设定" onClick={() => settings.current?.showModal()}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /><circle cx="8" cy="6" r="2" fill="var(--bg)" /><circle cx="16" cy="12" r="2" fill="var(--bg)" /><circle cx="10" cy="18" r="2" fill="var(--bg)" /></svg><span>全片设定</span></button>
      <label className="storyboard-model-picker"><span>分镜模型</span><select className="input" disabled={busy} value={normalizeStoryboardModel(project.config.storyboardModel)} onChange={e => update(p => ({ config: { ...p.config, storyboardModel: normalizeStoryboardModel(e.target.value) } }))}>{storyboardModels.map(model => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label>
      <button className="button ghost" disabled={busy || !project.text.trim()} onClick={split}>{splitting ? "正在拆分…" : project.shots.length ? "重新拆分" : "拆分分镜"}</button>
      {!!project.shots.length && <>
        <button className="button secondary" disabled={busy || !missing.length} onClick={() => generate(missing)}>补齐画面{missing.length ? ` (${missing.length})` : ""}</button>
        <ProductionRunner states={states} compact />
      </>}
</div>
    </div>
    <dialog ref={settings} className="modal workbench-settings workbench-global-settings"><header className="modal-head"><h2>全片设定</h2><button className="button ghost" onClick={() => settings.current?.close()}>关闭</button></header>
      <section className="story-meta">
        <label className="field"><span>视频标题</span><input className="input" maxLength={30} value={meta.title} disabled={busy} onChange={e => setMeta({ title: e.target.value })} /></label>
        <label className="field"><span>开头钩子</span><input className="input" maxLength={14} value={meta.hook} disabled={busy} onChange={e => setMeta({ hook: e.target.value })} /></label>
        <label className="field"><span>封面大字</span><input className="input" maxLength={12} value={meta.coverText} disabled={busy} onChange={e => setMeta({ coverText: e.target.value })} /></label>
        <label className="field wide"><span>统一视觉设定</span><textarea className="input" rows={5} maxLength={1500} value={meta.visualBible} disabled={busy} onChange={e => setMeta({ visualBible: e.target.value })} /></label>
        <label className="field"><span>配音语速 {speed.toFixed(2)}x</span><input type="range" min={SPEECH_SPEED.min} max={SPEECH_SPEED.max} step={SPEECH_SPEED.step} value={speed} disabled={busy} onChange={e => setSpeed(Number(e.target.value))} /></label>
      </section><button className="button secondary" onClick={exportShots}>导出分镜 JSON</button>
    <div className="page-actions"><button className="button ghost" disabled={locked || splitting} onClick={() => router.push(`/projects/${project.id}/setup`)}>上一步：文案</button></div>

    </dialog>
    {notice && <div className="banner" role="status">{notice}</div>}
    {drift && <div className="banner is-warn" role="status">分镜旁白和第一步的原文不一致。成片按分镜旁白配音；如果是误改，可以重新拆分。</div>}
    {splitting && <div className="split-progress surface" role="status">
      <div><strong>{progress?.stage || "正在连接模型"}</strong><span className="muted">{progress?.shots ? `已写出 ${progress.shots} / 约 ${progress.targetShots} 个镜头` : progress?.targetShots ? `目标约 ${progress.targetShots} 个镜头` : ""}{progress?.elapsedSeconds ? ` · 已等待 ${progress.elapsedSeconds} 秒` : ""}</span></div>
      <div className="split-stages" aria-label="拆分阶段">{["规划镜头", "编写分镜", "校验原文"].map((label, i) => <span key={label} className={i === (progress?.phase === "validating" ? 2 : progress?.phase === "writing" ? 1 : 0) ? "is-active" : ""}>{String(i + 1).padStart(2, "0")}　{label}</span>)}</div>
      {progress?.phase === "planning" && <p className="field-note">模型正在规划镜头，尚未返回可展示的分镜内容。</p>}
      {!!progress?.drafts?.length && <ol className="split-drafts" start={Math.max(1, progress.shots - progress.drafts.length + 1)} aria-label="已输出旁白草稿">{progress.drafts.map((draft, i) => <li key={i}>{draft}</li>)}</ol>}
      <progress max={100} value={progress?.phase === "validating" ? 98 : progress?.shots ? Math.min(95, progress.shots / Math.max(1, progress.targetShots) * 95) : undefined} aria-label="分镜生成进度" />
    </div>}
    {splitting && !project.shots.length && <div className="storyboard-split-wait" aria-busy="true"><span className="spinner" aria-hidden="true" /><h2>正在编排镜头</h2><p>完成后会自动进入分镜工作台。</p></div>}
    {selected ? <div className="workbench-body">
      <div className="workbench-stage">
        <ShotCard key={selected.id} shot={selected} index={selectedIndex} count={project.shots.length} ratio={project.config.ratio}
          image={states[project.tasks[selected.id]]} hasTask={!!project.tasks[selected.id]} stale={!!project.staleImages?.includes(selected.id)} submitting={submitting.includes(selected.id)} disabled={busy}
          onChange={patch => change(selected.id, patch)} onMove={d => move(selectedIndex, d)} onMerge={() => merge(selectedIndex)} onSplit={at => splitAt(selectedIndex, at)} onDelete={() => remove(selectedIndex)}
          onGenerate={() => generate([selected])} onPreview={() => setPreview(selected)} onZoom={setZoom} speed={speed} pack={pack}
          workbench onPrevious={() => setSelectedId(project.shots[selectedIndex - 1].id)} onNext={() => setSelectedId(project.shots[selectedIndex + 1].id)} />
      </div>
      <div className="workbench-strip-wrap">
        <button type="button" className="strip-arrow" aria-label="向左滚动镜头列表" disabled={stripEdges.start} onClick={() => scrollStrip(-1)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg></button>
      <nav ref={strip} className="workbench-strip" aria-label="镜头时间线">{project.shots.map((s, i) => {
        const state = states[project.tasks[s.id]];
        const status = submitting.includes(s.id) ? "提交中" : !project.tasks[s.id] ? "待生成" : state?.status === "query_error" ? "查询重试中" : state?.status === "failed" ? "生成失败" : !imageDone(state) ? "生成中" : project.staleImages?.includes(s.id) ? "需重生" : "已就绪";
        return <button type="button" key={s.id} aria-current={i === selectedIndex ? "true" : undefined} onClick={() => setSelectedId(s.id)} title={s.narration} className="workbench-frame">
          <span className="frame-image">
            {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
            {imageDone(state) ? <img src={withImageVariant(state!.url!, "thumb")} alt="" loading="lazy" decoding="async" /> : <span>{status}</span>}
          </span><span className="frame-caption"><strong>{String(i + 1).padStart(2, "0")}</strong><span>{s.narration}</span><small>{seconds[i].toFixed(1)}s · {status}</small></span>
        </button>;
      })}</nav>
        <button type="button" className="strip-arrow" aria-label="向右滚动镜头列表" disabled={stripEdges.end} onClick={() => scrollStrip(1)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
      </div>

    </div> : !splitting && <div className="empty-state"><h2>还没有分镜</h2><p>点击“拆分分镜”开始，旁白逐字保留原文。</p></div>}
    <footer className="setup-actions storyboard-actions"><div className="setup-actions-inner"><span className={`setup-save is-${saveState}`} role="status"><span aria-hidden>{saveState === "saved" ? "✓" : saveState === "failed" ? "!" : "·"}</span>{{ saved: "修改已自动保存", dirty: "有未保存的修改", saving: "正在保存…", failed: "保存失败，请重试" }[saveState]}</span><span className="setup-summary">画面 {project.shots.filter(s => imageDone(states[project.tasks[s.id]]) && !project.staleImages?.includes(s.id)).length}/{project.shots.length} · 约 {Math.round(total)} 秒</span>      <button className="button primary large" disabled={locked || splitting || (!readOnly && !project.shots.length)} onClick={async () => { try { update({ step: 3 }); await save(); router.push(`/projects/${project.id}/export`); } catch { setNotice("保存失败，请重试。"); } }}>下一步：成片与导出<span aria-hidden>→</span></button></div></footer>
    {preview && <div className="modal-backdrop" role="presentation" onClick={e => { if (e.target === e.currentTarget) setPreview(null); }}><div className="modal preview-modal" role="dialog" aria-modal="true" aria-label="单镜预览">
      <header className="modal-head"><h2>分镜 {project.shots.findIndex(s => s.id === preview.id) + 1} 预览</h2><button className="button ghost" onClick={() => setPreview(null)}>关闭</button></header>
      <VideoPreview autoPlay props={previewProps(project, states, { shots: [project.shots.find(s => s.id === preview.id) || preview], hook: false, endCard: false, publicProjectId: readOnly ? project.id : undefined })} />
      <p className="field-note">按约 {charsPerSecond(speed).toFixed(1)} 字/秒（语速 {speed.toFixed(2)}x）估算时长，不带配音。整片预览请到下一步。</p>
    </div></div>}
    {zoom && <div className="modal-backdrop" role="presentation" onClick={() => setZoom("")}><div className="lightbox" role="dialog" aria-modal="true" aria-label="画面大图">
      {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
      <img src={zoom} alt="分镜画面大图" /><button className="button ghost" onClick={() => setZoom("")}>关闭</button>
    </div></div>}
  </div>;
}
