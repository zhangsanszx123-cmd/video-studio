"use client";
import { useEffect, useState } from "react";

type Job = { id: string; status: string; stage: string; progress: number; url?: string };
type Props = { shotId: number; imageTaskId?: string; imageReady: boolean; ratio: string; camera: string; refreshKey?: number; batchBusy?: boolean };
import { guessMotion, motionOptions } from "@/lib/contracts";
export { guessMotion, motionOptions };

export default function ShotVideo({ shotId, imageTaskId, imageReady, ratio, camera, refreshKey = 0, batchBusy = false }: Props) {
  const [seconds, setSeconds] = useState(4);
  const [motion, setMotion] = useState<string>(guessMotion(camera));
  const [job, setJob] = useState<Job | null>(null);
  const [jobId, setJobId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [queryTick, setQueryTick] = useState(0);
  const optionKey = `yingke-video-options:${imageTaskId || "none"}:${ratio}`;
  const storageKey = `yingke-video:${imageTaskId || "none"}:${ratio}:${seconds}:${motion}`;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(optionKey) || "null");
      setSeconds(saved?.seconds >= 2 && saved.seconds <= 15 ? saved.seconds : 4);
      setMotion(saved?.motion && saved.motion in motionOptions ? saved.motion : guessMotion(camera));
    } catch { setSeconds(4); setMotion(guessMotion(camera)); }
  }, [optionKey, camera]);

  function changeOptions(nextMotion: string, nextSeconds: number) {
    setMotion(nextMotion); setSeconds(nextSeconds);
    try { localStorage.setItem(optionKey, JSON.stringify({ motion: nextMotion, seconds: nextSeconds })); } catch {}
  }

  useEffect(() => {
    setJob(null); setError("");
    try { setJobId(localStorage.getItem(storageKey) || ""); } catch { setJobId(""); }
  }, [storageKey, refreshKey]);

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false; let timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    async function poll() {
      try {
        const response = await fetch(`/api/videos/${jobId}`, { cache: "no-store", signal: abort.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "读取视频任务失败。");
        if (cancelled) return;
        setJob(data);
        if (["queued", "rendering"].includes(data.status)) timer = setTimeout(poll, 2000);
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "视频任务查询失败，请刷新重试。"); }
    }
    poll(); return () => { cancelled = true; abort.abort(); clearTimeout(timer); };
  }, [jobId, queryTick, refreshKey]);

  async function generate() {
    setSubmitting(true); setError("");
    try {
      const response = await fetch("/api/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId, imageTaskId, seconds, motion, ratio }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "创建渲染任务失败。");
      try { localStorage.setItem(storageKey, data.id); } catch {}
      setJob(data); setJobId(data.id);
    } catch (e) { setError(e instanceof Error ? e.message : "视频生成失败。"); }
    finally { setSubmitting(false); }
  }
  const active = submitting || (!!jobId && !job && !error) || (!!job && ["queued", "rendering"].includes(job.status));

  return <div className="shot-video">
    <div className="field-heading image-heading"><strong>分镜视频</strong><span>Remotion</span></div>
    <div className="shot-video-area">
      {job?.url ? <video key={job.url} controls playsInline preload="metadata" src={job.url} aria-label={`分镜 ${shotId} 视频`} /> : <div className="image-placeholder" role="status">
        <span className={active ? "image-spinner" : "image-placeholder-icon"} aria-hidden>{active ? "" : "▷"}</span>
        <strong>{active ? job?.stage || "正在准备视频" : job?.status === "failed" ? "视频生成失败" : "分镜视频"}</strong>
        <p>{error || (job?.status === "failed" ? job.stage : active ? `渲染进度 ${job?.progress || 0}%` : imageReady ? "分镜图已就绪，点击下方按钮生成视频" : "先生成中间的分镜图，再生成视频")}</p>
        {active && <progress max={100} value={job?.progress || 0} aria-label="视频渲染进度" />}
      </div>}
    </div>
    <div className="video-options"><label>运镜<select value={motion} disabled={batchBusy || active} onChange={e => changeOptions(e.target.value, seconds)}>{Object.entries(motionOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>时长（秒）<input type="number" min={2} max={15} step={1} disabled={batchBusy || active} value={seconds} onChange={e => {const n = Number(e.target.value); if (Number.isFinite(n)) changeOptions(motion, n);}} /></label></div>
    <div className="image-actions"><button className="button secondary" disabled={batchBusy || !imageReady || active || seconds < 2 || seconds > 15} onClick={generate}>{active ? "正在生成视频…" : job?.url ? "重新生成视频" : "生成分镜视频"}</button>{job?.url && <a className="button secondary" href={job.url} download={`shot-${shotId}.mp4`}>下载 MP4</a>}</div>
    {error && jobId && <button className="text-button" onClick={() => { setError(""); setQueryTick(n => n + 1); }}>重新查询视频进度</button>}
    {error && job?.url && <p className="video-error" role="status">{error}</p>}
    <small className="video-footnote">{seconds} 秒 · 30 fps · 无声片段（整片加入配音字幕）</small>
  </div>;
}


