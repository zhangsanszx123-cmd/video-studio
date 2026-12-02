"use client";

import { useEffect, useRef, useState } from "react";

type Result = { status: string; progress: number; url?: string; error?: string };
type Props = { taskId?: string; shotId: number; ratio: string; busy: boolean; canGenerate: boolean; onGenerate: () => void; onReady: (url: string, shotId: number, taskId?: string) => void };

export default function ShotImage({ taskId, shotId, ratio, busy, canGenerate, onGenerate, onReady }: Props) {
  const [result, setResult] = useState<Result | null>(null);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const previewDialog = useRef<HTMLDialogElement>(null);

  function showImage() {
    const dialog = previewDialog.current;
    if (dialog && !dialog.open) dialog.showModal();
  }

  useEffect(() => { previewDialog.current?.close(); }, [taskId]);

  useEffect(() => {
    if (!taskId) { setResult(null); return; }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const abort = new AbortController();
    const started = Date.now();
    setResult({ status: "queued", progress: 0 }); setLoadError(false);
    async function poll() {
      try {
        const response = await fetch(`/api/images/${encodeURIComponent(taskId!)}`, { cache: "no-store", signal: abort.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "查询图片失败，请重试查询。");
        if (cancelled) return;
        setResult(data);
        if (data.status === "completed") {
          if (data.url) onReady(data.url, shotId, taskId);
          else setResult({ ...data, error: "任务已完成，但没有返回图片地址。" });
          return;
        }
        if (data.status === "failed") return;
        if (Date.now() - started > 20 * 60 * 1000) throw new Error("等待时间较长，可继续查询原任务，无需重复生成。");
        timer = setTimeout(poll, 6000);
      } catch (error) {
        if (!cancelled) setResult({ status: "query_error", progress: 0, error: error instanceof Error ? error.message : "查询失败，请重试。" });
      }
    }
    poll();
    return () => { cancelled = true; abort.abort(); clearTimeout(timer); };
  }, [taskId, retry, shotId, onReady]);

  const waiting = !!taskId && (!result || ["pending", "queued", "in_progress", "processing", "running"].includes(result.status)) && !result?.error;
  return <div className="shot-visual">
    <div className="field-heading image-heading"><strong>分镜图</strong><span>{ratio}</span></div>
    <div className={`shot-image-area ${result?.url ? "has-image" : ""}`}>
      {result?.url && !loadError ? <button type="button" onClick={showImage} className="image-link" aria-label={`查看分镜 ${shotId} 大图`}>
        {/* Service returns signed image URLs; native img preserves the provider URL. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={result.url} alt={`分镜 ${shotId} 生成画面`} onError={() => setLoadError(true)} />
        <span className="image-zoom">查看大图</span>
      </button> : <div className="image-placeholder" role="status">
        <span className={waiting || busy ? "image-spinner" : "image-placeholder-icon"} aria-hidden>{waiting || busy ? "" : "▧"}</span>
        <strong>{loadError ? "图片加载失败" : result?.error ? "暂时没有生成图片" : waiting ? "正在生成分镜图" : busy ? "正在提交生成任务" : "等待生成分镜图"}</strong>
        <p>{loadError ? "可打开原图查看，或重新查询图片地址。" : result?.error || (waiting ? "完成后将在这里自动显示" : "确认左侧内容后，点击下方生成")}</p>
        {waiting && <progress max={100} value={Math.min(100, Math.max(0, result?.progress || 0))} aria-label="图片生成进度" />}
      </div>}
    </div>
    <div className="image-actions">
      {result?.url && <button type="button" className="button secondary" onClick={showImage}>查看原图</button>}
      {(result?.error || loadError) && <button className="button secondary" onClick={() => setRetry(n => n + 1)}>重新查询</button>}
      <button className="button secondary" disabled={busy || waiting || !canGenerate} onClick={onGenerate}>{busy ? "正在提交…" : result?.url || result?.status === "failed" ? "重新生成图片" : "生成分镜图"}</button>
    </div>
    {taskId && <small className="task-reference">任务：{taskId}</small>}
    <dialog ref={previewDialog} className="image-preview-dialog" aria-label={`分镜 ${shotId} 原图`} onClick={e => { if (e.target === e.currentTarget) previewDialog.current?.close(); }}>
      <div className="image-preview-content"><header><strong>分镜 {shotId} · 原图</strong><button type="button" className="button secondary" onClick={() => previewDialog.current?.close()}>关闭预览</button></header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {result?.url && <img src={result.url} alt={`分镜 ${shotId} 原图`} />}
      </div>
    </dialog>
  </div>;
}
