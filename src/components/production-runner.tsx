"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useProject } from "./project-provider";
import { api, generateSpeech, imageDone, jobActive, message, queryImageState, sleep, type ImageState, type Job } from "@/lib/client";
import { imagePayload, shotsNeedingImages, submitImageBatch } from "@/lib/image-production";

const IMAGE_WAIT_MS = 15 * 60_000;
const MAX_QUERY_FAILURES = 6;

type Confirm = { images: number; speech: boolean; resolve: (ok: boolean) => void };

export default function ProductionRunner({ states, showResult = false, compact = false, workbench = false, resultCurrent = false, onJobChange }: { states: Record<string, ImageState>; showResult?: boolean; compact?: boolean; workbench?: boolean; resultCurrent?: boolean; onJobChange?: (job: Job | null) => void }) {
  const { project, update, save, locked, setLocked, readOnly, publicSnapshot } = useProject();
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [queryError, setQueryError] = useState("");
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [jobSnapshot, setJob] = useState<Job | null>(publicSnapshot?.job ?? null);
  const job = jobSnapshot?.id === project.finalVideoId ? jobSnapshot : null;
  const stop = useRef(false);
  const activeRun = useRef(false);
  const latest = useRef(project);
  useEffect(() => { latest.current = project; }, [project]);

  const finalId = project.finalVideoId;
  useEffect(() => { onJobChange?.(job?.id === finalId ? job : null); }, [job, finalId, onJobChange]);
  useEffect(() => {
    if (!finalId) return;
    let cancelled = false; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await api<Job>(readOnly ? `/api/public/projects/${project.id}/data/final` : `/api/videos/${finalId}`, { timeout: 30_000 });
        if (cancelled) return;
        setJob(data); setQueryError("");
        const cover = `/api/videos/${data.id}/file?type=cover`;
        if (!readOnly && data.status === "completed" && data.hasCover && latest.current.coverUrl !== cover) update({ coverUrl: cover });
        if (jobActive(data)) timer = setTimeout(poll, 2000);
      } catch { if (!cancelled) { setQueryError("暂时无法查询成片，正在重查原任务。"); timer = setTimeout(poll, 5000); } }
    }
    poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [finalId, update, readOnly, project.id]);

  const shots = project.shots;
  const imagesReady = shots.filter(s => project.tasks[s.id] && imageDone(states[project.tasks[s.id]]) && !project.staleImages?.includes(s.id)).length;
  const speechReady = !!project.speechId && !project.speechStale;
  const rendering = jobActive(job);

  async function run() {
    if (readOnly || activeRun.current || locked || !shots.length) return;
    activeRun.current = true;
    stop.current = false; setRunning(true); setLocked(true); setError("");
    try {
      const need = shotsNeedingImages(latest.current, states);
      const needSpeech = !latest.current.speechId || !!latest.current.speechStale;
      if (need.length || needSpeech) {
        const ok = await new Promise<boolean>(resolve => setConfirm({ images: need.length, speech: needSpeech, resolve }));
        setConfirm(null);
        if (!ok) return;
      }
      let tasks = { ...latest.current.tasks };
      await save();
      // Submit with two requests in flight; each image is billed by the provider.
      for (let i = 0; i < need.length && !stop.current; i += 2) {
        setStage(`正在提交画面 ${Math.min(i + 2, need.length)}/${need.length}`);
        const batch = need.slice(i, i + 2);
        await submitImageBatch(batch,
          async s => (await api<{ id: string }>("/api/images", { json: imagePayload(latest.current, s), timeout: 180_000 })).id,
          async (s, id) => {
            tasks = { ...tasks, [s.id]: id };
            update(p => ({ tasks: { ...p.tasks, [s.id]: id }, staleImages: (p.staleImages || []).filter(n => n !== s.id) }));
            await save();
          });
      }
      if (stop.current) return;
      const deadline = Date.now() + IMAGE_WAIT_MS;
      let queryFailures = 0;
      for (;;) {
        const ids = latest.current.shots.map(s => tasks[s.id]);
        // Query errors are transient (network); only a provider "failed" status counts as a failure.
        const statuses = await Promise.all(ids.map(queryImageState));
        queryFailures = statuses.some(s => s.status === "query_error") ? queryFailures + 1 : 0;
        if (queryFailures >= MAX_QUERY_FAILURES) throw new Error("连续多次无法查询画面进度，请检查网络后再点一键成片，已提交的画面不会重复计费。");
        if (Date.now() > deadline) throw new Error("等待画面生成超时，请稍后再点一键成片继续，已提交的画面不会重复计费。");
        const failed = latest.current.shots.filter((_, i) => statuses[i].status === "failed");
        if (failed.length) throw new Error(`分镜 ${failed.map(s => latest.current.shots.indexOf(s) + 1).join("、")} 生图失败，未自动重试。请先核查服务商任务记录；确认后可在分镜页单独重新生成（会再次计费）。`);
        const done = statuses.filter(imageDone).length;
        setStage(statuses.some(s => s.status === "query_error") ? `画面查询暂时失败，正在重查原任务 ${done}/${ids.length}（不会重新生图）` : `等待画面生成 ${done}/${ids.length}`);
        if (done === ids.length || stop.current) break;
        await sleep(5000);
      }
      if (stop.current) return;
      if (!latest.current.speechId || latest.current.speechStale) {
        setStage("正在生成配音和逐字时间戳");
        const speechId = await generateSpeech(latest.current.shots.map(s => s.narration).join("").trim(), latest.current.config.speechSpeed);
        update({ speechId, speechStale: false });
      }
      if (stop.current) return;
      setStage("正在提交成片渲染");
      await save();
      const created = await api<Job>("/api/videos/final", { json: { projectId: latest.current.id }, timeout: 180_000 });
      setJob(created);
      update({ finalVideoId: created.id, step: 3 });
      await save();
    } catch (e) { setError(message(e, "制作中断，请重试。")); }
    finally { activeRun.current = false; setRunning(false); setLocked(false); setStage(""); }
  }

  const steps = [
    { label: "分镜画面", done: imagesReady === shots.length && shots.length > 0, detail: `${imagesReady}/${shots.length}` },
    { label: "配音与卡点", done: speechReady, detail: speechReady ? "已生成" : project.speechStale ? "需重新生成" : "未生成" },
    { label: "渲染成片", done: job?.status === "completed", detail: rendering ? `${job!.progress}%` : job?.status === "completed" ? `${job.seconds?.toFixed(1)} 秒` : job?.status === "failed" ? "失败" : "未开始" },
  ];
  const busy = locked || running || rendering || readOnly;
  return <section className={`surface runner ${compact ? "runner-compact" : ""} ${workbench ? "runner-workbench" : ""}`} aria-label="一键成片">
    {!workbench && <h2>一键成片</h2>}
    {(!workbench || job?.status !== "completed") && <ol className="runner-steps">{steps.map(s => <li key={s.label} className={s.done ? "is-done" : ""}><span className="dot" aria-hidden>{s.done ? "✓" : ""}</span><strong>{s.label}</strong><span className="muted">{s.detail}</span></li>)}</ol>}
    {(stage || rendering) && <div className="runner-progress" role="status"><p>{stage || job?.stage}</p><progress max={100} value={rendering ? job!.progress : undefined} aria-label="制作进度" /></div>}
    {job?.status === "failed" && !running && <p className="field-error" role="alert">{job.stage}</p>}
    {queryError && <p className="field-note" role="status">{queryError}</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="runner-actions">
      {workbench && <span className="export-file" title={project.name}>{job?.status === "completed" ? <><svg width="20" height="24" viewBox="0 0 20 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M3 1h9l5 5v17H3zM12 1v6h5" /><path d="m8 11 5 3-5 3z" /></svg><span>{project.name}.mp4</span></> : "素材就绪后，即可生成成片"}</span>}
      {workbench && job?.status === "completed" && job.url && <a className="button primary large" href={job.url} download={`${project.name}.mp4`}>{resultCurrent ? "下载 MP4" : "下载上次成片"}</a>}
      <button className={`button primary large ${workbench ? "" : "block"}`} disabled={busy || !shots.length} onClick={run}>{running ? "制作中…" : rendering ? "正在渲染…" : job?.status === "completed" ? workbench ? "重新出片" : "按当前设置重新出片" : "一键生成成片"}</button>
      {running && <button className="button ghost block" onClick={() => { stop.current = true; setStage("已请求停止，当前请求完成后结束"); }}>停止</button>}
      {workbench && job?.status === "completed" && job.url && <>
        <details className="export-more"><summary>更多导出</summary><div>{job.hasCover && <a href={`${job.url}?type=cover`} download="cover.png">下载封面</a>}<a href={`${job.url}?type=srt`} download="subtitles.srt">下载字幕 SRT</a></div></details>
      </>}
    </div>
    {!workbench && <p className="field-note">会依次补齐缺失画面、生成配音，然后渲染整片。已有素材不会重复生成，开始收费步骤前会先确认。</p>}
    {job?.status === "completed" && job.url && !workbench && (showResult
      ? <div className="result-block"><video controls playsInline preload="metadata" src={job.url} aria-label="成片预览" /><div className="download-row"><a className="button primary" href={job.url} download="video.mp4">下载 MP4</a>{job.hasCover && <a className="button secondary" href={`${job.url}?type=cover`} download="cover.png">下载封面</a>}<a className="button ghost" href={`${job.url}?type=srt`} download="subtitles.srt">下载字幕 SRT</a></div></div>
      : !compact && <Link className="button secondary block" href={`/projects/${project.id}/export`}>查看成片与导出</Link>)}
    {confirm && <div className="modal-backdrop" role="presentation"><div className="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <h2 id="confirm-title">开始生成？</h2>
      <p>这次会调用付费服务：</p>
      <ul className="bullet-list">{confirm.images > 0 && <li>生成 {confirm.images} 张分镜画面</li>}{confirm.speech && <li>生成 1 段配音（约 {shots.map(s => s.narration).join("").length} 字）</li>}<li>本地渲染成片，免费</li></ul>
      <p className="field-note">查询失败只会重查原任务，生图失败不会自动付费重试。提交结果不明时会阻止重复提交，请先核查服务商记录。</p>
      <div className="modal-actions"><button className="button ghost" onClick={() => confirm.resolve(false)}>取消</button><button className="button primary" autoFocus onClick={() => confirm.resolve(true)}>确认生成</button></div>
    </div></div>}
  </section>;
}
