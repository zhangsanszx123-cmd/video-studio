"use client";
import { useEffect, useRef, useState } from "react";
import type { Shot } from "@/lib/contracts";
import { guessMotion, motionOptions } from "./shot-video";

type Job = { id: string; status: string; progress: number; stage: string };
type Props = { shots: Shot[]; tasks: Record<number, string>; ratio: string; disabled: boolean; onBusy: (busy: boolean) => void; onJobChange: () => void };

export default function BatchVideos({ shots, tasks, ratio, disabled, onBusy, onJobChange }: Props) {
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [completed, setCompleted] = useState(0);
  const stop = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; stop.current = true; }; }, []);

  async function request(url: string, init?: RequestInit) {
    const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(120_000) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "请求失败，请重试。");
    return data;
  }

  async function run() {
    if (running) return;
    stop.current = false; setRunning(true); onBusy(true); setCompleted(0);
    try {
      // Check every source before creating any render jobs.
      for (const shot of shots) {
        if (stop.current) break;
        setMessage(`正在检查分镜 ${shot.id} 的图片…`);
        if (!tasks[shot.id]) throw new Error(`分镜 ${shot.id} 还没有图片，请先生成全部分镜图。`);
        const image = await request(`/api/images/${encodeURIComponent(tasks[shot.id])}`);
        if (image.status !== "completed" || !image.url) throw new Error(`分镜 ${shot.id} 的图片尚未就绪，请等待完成或重新生成。`);
      }
      let done = 0;
      for (const shot of shots) {
        if (stop.current) break;
        const imageTaskId = tasks[shot.id];
        let seconds = 4, motion = guessMotion(shot.motion);
        try {
          const options = JSON.parse(localStorage.getItem(`yingke-video-options:${imageTaskId}:${ratio}`) || "null");
          if (Number.isFinite(options?.seconds) && options.seconds >= 2 && options.seconds <= 15) seconds = options.seconds;
          if (typeof options?.motion === "string" && options.motion in motionOptions) motion = options.motion;
        } catch {}
        const storageKey = `yingke-video:${imageTaskId}:${ratio}:${seconds}:${motion}`;
        let job: Job | null = null;
        const previousId = localStorage.getItem(storageKey);
        if (previousId) {
          const response = await fetch(`/api/videos/${previousId}`, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
          if (response.ok) job = await response.json();
          else if (response.status !== 404) throw new Error("查询已有视频失败，请稍后重试，避免重复渲染。");
        }
        if (!job || job.status === "failed") {
          job = await request("/api/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shotId: shot.id, imageTaskId, seconds, motion, ratio }) });
          localStorage.setItem(storageKey, job!.id);
          if (mounted.current) onJobChange();
        }
        while (job && ["queued", "rendering"].includes(job.status)) {
          if (!mounted.current) return;
          setMessage(`已完成 ${done}/${shots.length}，正在渲染分镜 ${shot.id}：${job.progress}%${stop.current ? "（当前任务结束后停止）" : ""}`);
          await new Promise(resolve => setTimeout(resolve, 2000));
          job = await request(`/api/videos/${job.id}`);
        }
        if (!job || job.status !== "completed") throw new Error(`分镜 ${shot.id}：${job?.stage || "渲染失败"}`);
        done++; if (mounted.current) { setCompleted(done); onJobChange(); }
      }
      if (mounted.current) setMessage(stop.current ? "批量队列已停止，已提交的任务会继续完成。可再次点击继续。" : `全部 ${shots.length} 条分镜视频已完成，可在各分镜右侧播放、下载。`);
    } catch (e) { if (mounted.current) setMessage(e instanceof Error ? e.message : "批量渲染失败，请重试。"); }
    finally { if (mounted.current) { setRunning(false); onBusy(false); } }
  }

  return <div className="batch-videos">
    <div className="batch-actions"><button className="button primary" disabled={disabled || running || !shots.length} onClick={run}>{running ? "正在批量渲染…" : "渲染全部视频"}</button>{running && <button className="button secondary" onClick={() => { stop.current = true; setMessage("已请求停止，当前已提交的任务会继续完成。"); }}>停止后续任务</button>}</div>
    {message && <div className="batch-message" role="status"><p>{message}</p>{running && <progress value={completed} max={shots.length || 1} aria-label="全部视频渲染进度" />}</div>}
    <small>按各分镜的运镜和时长顺序渲染，跳过已完成视频。队列运行时请保留页面；完成后进入第三步“合成导出”。</small>
  </div>;
}

