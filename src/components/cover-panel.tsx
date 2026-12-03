"use client";
import { Thumbnail } from "@remotion/player";
import { useEffect, useState } from "react";
import { useProject } from "./project-provider";
import { api, imageDone, jobActive, message, type ImageState, type Job } from "@/lib/client";
import { Cover, coverSizes, type CoverRatio } from "@/remotion/FinalVideo";

const ratios: { ratio: CoverRatio; key: string; label: string }[] = [
  { ratio: "3:4", key: "cover-3x4", label: "竖版 3:4" },
  { ratio: "4:3", key: "cover-4x3", label: "横版 4:3" },
];

/** Douyin publish covers: live preview of both crops, then a local render to downloadable PNGs. */
export default function CoverPanel({ states }: { states: Record<string, ImageState> }) {
  const { project, update, save, locked } = useProject();
  const [job, setJob] = useState<Job | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const withImage = project.shots.filter(s => imageDone(states[project.tasks[s.id]]));
  const shot = withImage.find(s => s.id === project.covers?.shotId) ?? withImage[0];
  const src = shot ? states[project.tasks[shot.id]]?.url || "" : "";
  const meta = project.meta;
  const coverText = (meta.coverText || meta.hook || meta.title).trim();
  const jobId = project.covers?.jobId;

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false, timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await api<Job>(`/api/videos/${jobId}`, { timeout: 30_000 });
        if (cancelled) return;
        setJob(data);
        if (jobActive(data)) timer = setTimeout(poll, 1500);
      } catch { if (!cancelled) setJob(null); }
    }
    poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [jobId]);

  async function render() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      await save();
      const created = await api<Job>("/api/covers", { json: { projectId: project.id }, timeout: 120_000 });
      setJob(created);
      update(p => ({ covers: { ...p.covers, jobId: created.id } }));
    } catch (e) { setError(message(e, "生成封面失败。")); }
    finally { setBusy(false); }
  }
  const setMeta = (patch: Partial<typeof meta>) => update(p => ({ meta: { ...p.meta, ...patch } }));
  const rendering = busy || jobActive(job);
  const done = job?.status === "completed" && job.id === jobId;

  return <section className="surface settings-stack cover-panel" aria-label="抖音封面">
    <h2>抖音封面</h2>
    <div className="field-grid">
      <label className="field"><span>封面大字</span><input className="input" maxLength={12} value={meta.coverText} placeholder={meta.hook || "不填则用开头钩子"} disabled={locked} onChange={e => setMeta({ coverText: e.target.value })} /></label>
      <label className="field"><span>标题条（可不填）</span><input className="input" maxLength={30} value={meta.title} disabled={locked} onChange={e => setMeta({ title: e.target.value })} /></label>
    </div>
    {withImage.length > 0 ? <fieldset className="field"><legend>封面画面</legend>
      <div className="cover-shots">{withImage.map(s => <button key={s.id} type="button" aria-pressed={shot?.id === s.id} disabled={locked} onClick={() => update(p => ({ covers: { ...p.covers, shotId: s.id } }))} title={s.narration}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
        <img src={states[project.tasks[s.id]]?.url} alt={`分镜 ${project.shots.indexOf(s) + 1}`} />
        <span>{project.shots.indexOf(s) + 1}</span>
      </button>)}</div>
    </fieldset> : <p className="field-note">还没有生成好的分镜画面，先回到分镜页生成画面。</p>}
    <div className="cover-previews">{ratios.map(({ ratio, key, label }) => {
      const size = coverSizes[ratio];
      return <figure key={ratio} className={`cover-preview is-${key}`}>
        <Thumbnail component={Cover} inputProps={{ src, coverText, title: meta.title.trim(), ratio }} compositionWidth={size.width} compositionHeight={size.height} durationInFrames={1} fps={30} frameToDisplay={0} style={{ width: "100%", aspectRatio: `${size.width} / ${size.height}` }} />
        <figcaption>{label} · {size.width}×{size.height}{done && <> · <a href={`/api/videos/${job!.id}/file?type=${key}`} download>下载 PNG</a></>}</figcaption>
      </figure>;
    })}</div>
    {rendering && <div className="runner-progress" role="status"><p>{job?.stage || "正在提交封面渲染"}</p><progress max={100} value={job?.progress} aria-label="封面进度" /></div>}
    {job?.status === "failed" && !rendering && <p className="field-error" role="alert">{job.stage}</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <button type="button" className="button primary block" disabled={locked || rendering || !src || !(coverText || meta.title.trim())} onClick={render}>{rendering ? "正在生成封面…" : done ? "按当前设置重新生成" : "生成 3:4 + 4:3 封面 PNG"}</button>
    <p className="field-note">本地渲染，不收费。画面会居中裁切到对应比例，主体偏边缘时可以换一张分镜画面。</p>
  </section>;
}
