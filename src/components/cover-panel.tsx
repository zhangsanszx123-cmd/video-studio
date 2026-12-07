"use client";
import { Thumbnail } from "@remotion/player";
import { useEffect, useState } from "react";
import { useProject } from "./project-provider";
import { api, imageDone, jobActive, message, type ImageState, type Job } from "@/lib/client";
import { Cover, coverSizes, type CoverRatio } from "@/remotion/FinalVideo";
import { withImageVariant } from "@/lib/image-variant";

const ratios: { ratio: CoverRatio; key: string; label: string }[] = [
  { ratio: "3:4", key: "cover-3x4", label: "竖版 3:4" },
  { ratio: "4:3", key: "cover-4x3", label: "横版 4:3" },
];

/** Douyin publish covers: live preview of both crops, then a local render to downloadable PNGs. */
export default function CoverPanel({ states }: { states: Record<string, ImageState> }) {
  const { project, update, save, locked, readOnly, publicSnapshot } = useProject();
  const [jobSnapshot, setJob] = useState<Job | null>(publicSnapshot?.coversJob ?? null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [queryError, setQueryError] = useState("");
  const [previewShotId, setPreviewShotId] = useState<number | null>(null);
  const withImage = project.shots.filter(s => imageDone(states[project.tasks[s.id]]));
  const activeShotId = readOnly ? (previewShotId ?? project.covers?.shotId) : project.covers?.shotId;
  const shot = withImage.find(s => s.id === activeShotId) ?? withImage[0];
  const src = shot && states[project.tasks[shot.id]]?.url ? withImageVariant(states[project.tasks[shot.id]]!.url!, "preview") : "";
  const meta = project.meta;
  const coverText = (meta.coverText || meta.hook || meta.title).trim();
  const jobId = project.covers?.jobId;
  const job = jobSnapshot?.id === jobId ? jobSnapshot : null;

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false, timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await api<Job>(readOnly ? `/api/public/projects/${project.id}/data/covers` : `/api/videos/${jobId}`, { timeout: 30_000 });
        if (cancelled) return;
        setJob(data); setQueryError("");
        if (jobActive(data)) timer = setTimeout(poll, 1500);
      } catch { if (!cancelled) { setQueryError("暂时无法查询封面，正在重查原任务。"); timer = setTimeout(poll, 5000); } }
    }
    poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [jobId, readOnly, project.id]);

  async function render() {
    if (readOnly || busy || locked || !shot) return;
    setBusy(true); setError("");
    try {
      // Persist the displayed source, including the fallback to the first completed image.
      update(p => ({ covers: { ...p.covers, shotId: shot.id } }));
      await save();
      const created = await api<Job>("/api/covers", { json: { projectId: project.id }, timeout: 120_000 });
      setJob(created);
      update(p => ({ covers: { ...p.covers, jobId: created.id } }));
      await save();
    } catch (e) { setError(message(e, "生成封面失败。")); }
    finally { setBusy(false); }
  }
  const setMeta = (patch: Partial<typeof meta>) => update(p => ({ meta: { ...p.meta, ...patch } }));
  const rendering = busy || jobActive(job);
  const done = job?.status === "completed" && job.id === jobId;
  const current = done && job.signature === JSON.stringify({ task: shot ? project.tasks[shot.id] : undefined, coverText, title: meta.title.trim() });

  return <section className="surface settings-stack cover-panel" aria-label="抖音封面">
    <header className="publish-section-head"><h2>封面预览</h2><span className="muted">3:4 / 4:3 · 本地生成</span></header>
    <div className="field-grid">
      <label className="field"><span>封面大字</span><input className="input" maxLength={12} value={meta.coverText} placeholder={meta.hook || "不填则用开头钩子"} disabled={locked || readOnly} onChange={e => setMeta({ coverText: e.target.value })} /></label>
      <label className="field"><span>标题条（可不填）</span><input className="input" maxLength={30} value={meta.title} disabled={locked || readOnly} onChange={e => setMeta({ title: e.target.value })} /></label>
    </div>
    <div className="cover-previews">{ratios.map(({ ratio, key, label }) => {
      const size = coverSizes[ratio];
      return <figure key={ratio} className={`cover-preview is-${key}`}>
        <div className="cover-ratio-canvas"><Thumbnail component={Cover} inputProps={{ src, coverText, title: meta.title.trim(), ratio }} compositionWidth={size.width} compositionHeight={size.height} durationInFrames={1} fps={30} frameToDisplay={0} style={{ width: "var(--cover-preview-width, 100%)", aspectRatio: `${size.width} / ${size.height}` }} /></div>
        <figcaption><strong>{label}</strong><span>{size.width}×{size.height}</span></figcaption>
      </figure>;
    })}</div>
    {withImage.length > 0 ? <div className="cover-source-row"><span>封面画面</span><div className="cover-shots" role="group" aria-label="选择封面画面">{withImage.map(s => <button key={s.id} type="button" aria-label={`选用分镜 ${project.shots.indexOf(s) + 1}`} aria-pressed={shot?.id === s.id} disabled={locked || rendering} onClick={() => readOnly ? setPreviewShotId(s.id) : update(p => ({ covers: { ...p.covers, shotId: s.id } }))} title={s.narration}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
      <img src={withImageVariant(states[project.tasks[s.id]]?.url || "", "thumb")} alt="" loading="lazy" decoding="async" /><span>{project.shots.indexOf(s) + 1}</span>
    </button>)}</div></div> : <p className="field-note">还没有完成的分镜画面，请回到分镜页生成。</p>}
    {rendering && <div className="runner-progress" role="status"><p>{job?.stage || "正在提交封面渲染"}</p><progress max={100} value={job?.progress} aria-label="封面进度" /></div>}
    {job?.status === "failed" && !rendering && <p className="field-error" role="alert">{job.stage}</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
    {queryError && <p className="field-note" role="status">{queryError}</p>}
    <div className="cover-export-row"><span className="muted">{done ? current ? "双比例封面已就绪" : "设置已修改，可重新生成封面" : "双比例 PNG · 免费渲染"}</span>
      <button type="button" className={`button ${done ? "ghost" : "primary"}`} disabled={locked || readOnly || rendering || !src || !(coverText || meta.title.trim())} onClick={render}>{rendering ? "正在生成封面…" : done ? "重新生成封面" : "生成封面"}</button>
      {done && <details className="export-more"><summary>下载封面</summary><div>{ratios.map(({key,label}) => <a key={key} href={readOnly ? `/api/public/projects/${project.id}/media/${key}` : `/api/videos/${job!.id}/file?type=${key}`} download>{label} PNG{current ? "" : "（上次）"}</a>)}</div></details>}
    </div>
  </section>;
}
