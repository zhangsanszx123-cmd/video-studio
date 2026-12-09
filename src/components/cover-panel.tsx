"use client";
import { useState } from "react";
import { useProject } from "./project-provider";
import { api, imageDone, imageFailed, message, type ImageState } from "@/lib/client";
import { buildCoverPrompt, type CoverAspect } from "@/lib/cover-prompt";
import { withImageVariant } from "@/lib/image-variant";
import { coverSizes } from "@/remotion/FinalVideo";

const ratios: { ratio: CoverAspect; key: "cover-3x4" | "cover-4x3"; label: string }[] = [
  { ratio: "3:4", key: "cover-3x4", label: "竖版 3:4" },
  { ratio: "4:3", key: "cover-4x3", label: "横版 4:3" },
];

/** Douyin publish covers: AI-generated 3:4 & 4:3 covers with unified headline typography baked into the prompt. */
export default function CoverPanel({ states }: { states: Record<string, ImageState> }) {
  const { project, update, save, locked, readOnly } = useProject();
  const [submitting, setSubmitting] = useState<CoverAspect[]>([]);
  const [error, setError] = useState("");
  const [previewShotId, setPreviewShotId] = useState<number | null>(null);

  const withImage = project.shots.filter(s => imageDone(states[project.tasks[s.id]]));
  const activeShotId = readOnly ? (previewShotId ?? project.covers?.shotId) : project.covers?.shotId;
  const shot = withImage.find(s => s.id === activeShotId) ?? withImage[0] ?? project.shots[0];
  const baseSrc = shot && states[project.tasks[shot.id]]?.url ? withImageVariant(states[project.tasks[shot.id]]!.url!, "preview") : "";
  const meta = project.meta;
  const coverText = (meta.coverText || meta.hook || meta.title).trim();
  const subtitle = (meta.coverSubtitle ?? "").trim();
  const autoPrompt = shot ? buildCoverPrompt({
    coverText: coverText || subtitle,
    subtitle: coverText ? subtitle : "",
    ratio: "3:4",
  }) : "";
  const customPrompt = project.covers?.prompt ?? "";

  const coverStateOf = (ratio: CoverAspect) => {
    const id = project.covers?.tasks?.[ratio];
    return id ? states[id] : undefined;
  };
  const isPending = (ratio: CoverAspect) => {
    if (submitting.includes(ratio)) return true;
    const id = project.covers?.tasks?.[ratio];
    const state = id ? states[id] : undefined;
    return !!id && !imageDone(state) && !imageFailed(state);
  };

  async function generate(targets: CoverAspect[]) {
    if (readOnly || locked || !shot || !targets.length) return;
    if (!coverText && !subtitle) { setError("请先填写封面大字或标题条。"); return; }
    const hasExisting = targets.some(r => !!project.covers?.tasks?.[r]);
    const label = targets.length === 2 ? "3:4 和 4:3 两张封面图" : `${targets[0]} 封面图`;
    if (!window.confirm(`将调用 AI 生图生成 ${label}，服务商会计费。${hasExisting ? "重新生成会再次计费，请先确认原任务状态。" : ""}确认继续？`)) return;
    setSubmitting(prev => [...new Set([...prev, ...targets])]);
    setError("");
    try {
      update(p => ({ covers: { ...p.covers, shotId: shot.id } }));
      await save();
      for (const ratio of targets) {
        const res = await api<{ id: string; ratio: CoverAspect }>("/api/covers", {
          json: {
            projectId: project.id,
            ratio,
            shotId: shot.id,
            coverText,
            title: subtitle,
            customPrompt: customPrompt.trim() || undefined,
            previousTaskId: project.covers?.tasks?.[ratio] || "",
          },
          timeout: 180_000,
        });
        update(p => ({ covers: { ...p.covers, shotId: shot.id, tasks: { ...p.covers?.tasks, [ratio]: res.id } } }));
        await save();
      }
    } catch (e) {
      setError(message(e, "提交封面生成失败。"));
    } finally {
      setSubmitting(prev => prev.filter(r => !targets.includes(r)));
    }
  }

  const setMeta = (patch: Partial<typeof meta>) => update(p => ({ meta: { ...p.meta, ...patch } }));
  const anyPending = ratios.some(r => isPending(r.ratio));
  const anyReady = ratios.some(r => imageDone(coverStateOf(r.ratio)));

  return <section className="surface settings-stack cover-panel" aria-label="抖音封面">
    <header className="publish-section-head"><h2>AI 封面生成</h2><span className="muted">3:4 / 4:3 · 手写标题风格</span></header>
    <div className="field-grid">
      <label className="field"><span>封面大字</span><input className="input" maxLength={12} value={meta.coverText} placeholder={meta.hook || "不填则用开头钩子"} disabled={locked || readOnly} onChange={e => setMeta({ coverText: e.target.value })} /></label>
      <label className="field"><span>副标题（可不填）</span><input className="input" maxLength={30} placeholder="留空则不显示副标题" value={meta.coverSubtitle ?? ""} disabled={locked || readOnly} onChange={e => setMeta({ coverSubtitle: e.target.value })} /></label>
    </div>
    <details>
      <summary>封面生图提示词（奶白与浅黄手写大字，按标题长度自动排版，可微调）</summary>
      <label className="field" style={{ marginTop: 10 }}>
        <textarea className="input" rows={7} maxLength={4000} disabled={locked || readOnly} value={customPrompt || autoPrompt} onChange={e => update(p => ({ covers: { ...p.covers, prompt: e.target.value } }))} />
      </label>
      {customPrompt && !readOnly && <button type="button" className="link-button" onClick={() => update(p => ({ covers: { ...p.covers, prompt: "" } }))}>恢复自动生成的统一风格提示词</button>}
    </details>
    <div className="cover-previews">{ratios.map(({ ratio, key, label }) => {
      const size = coverSizes[ratio];
      const state = coverStateOf(ratio);
      const pending = isPending(ratio);
      const ready = imageDone(state) && !!state?.url;
      const failed = imageFailed(state);
      const displaySrc = ready ? withImageVariant(state!.url!, "preview") : baseSrc;
      const downloadUrl = ready ? (readOnly ? `/api/public/projects/${project.id}/media/${key}` : state!.url!) : undefined;
      return <figure key={ratio} className={`cover-preview is-${key}`}>
        <div className="cover-ratio-canvas">
          <div style={{ position: "relative", width: "var(--cover-preview-width, 100%)", aspectRatio: `${size.width} / ${size.height}`, overflow: "hidden", borderRadius: 6, background: "#07070b" }}>
            {displaySrc
              // eslint-disable-next-line @next/next/no-img-element -- local asset route with variant support
              ? <img src={displaySrc} alt={`${label} 封面`} decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", opacity: pending ? 0.45 : 1 }} />
              : <div className="thumb-empty" style={{ height: "100%" }}><span>请先选择参考分镜</span></div>}
            {pending && <div className="thumb-empty" role="status" style={{ position: "absolute", inset: 0, background: "rgba(13,14,19,.6)" }}><span className="spinner" aria-hidden /><span>{submitting.includes(ratio) ? "提交中…" : `正在生成 ${state?.progress || 0}%`}</span></div>}
            {!ready && !pending && <span className="chip on-media" style={{ left: 8, top: 8, right: "auto" }}>{failed ? "生成失败" : "参考底图"}</span>}
            {ready && <span className="chip on-media status-ok" style={{ left: 8, top: 8, right: "auto" }}>AI 封面</span>}
          </div>
        </div>
        <figcaption>
          <strong>{label}</strong>
          <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
            {!readOnly && <button type="button" className="link-button" disabled={locked || pending || !shot || !(coverText || subtitle)} onClick={() => generate([ratio])}>{pending ? "生成中…" : ready ? "重生成" : `生成 ${ratio}`}</button>}
            {downloadUrl && <a className="link-button" href={downloadUrl} download={`${key}.png`}>下载</a>}
            <span>{size.width}×{size.height}</span>
          </span>
        </figcaption>
      </figure>;
    })}</div>
    {withImage.length > 0 ? <div className="cover-source-row"><span>参考底图</span><div className="cover-shots" role="group" aria-label="选择参考分镜画面">{withImage.map(s => <button key={s.id} type="button" aria-label={`选用分镜 ${project.shots.indexOf(s) + 1}`} aria-pressed={shot?.id === s.id} disabled={locked || anyPending} onClick={() => readOnly ? setPreviewShotId(s.id) : update(p => ({ covers: { ...p.covers, shotId: s.id } }))} title={s.narration}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
      <img src={withImageVariant(states[project.tasks[s.id]]?.url || "", "thumb")} alt="" loading="lazy" decoding="async" /><span>{project.shots.indexOf(s) + 1}</span>
    </button>)}</div></div> : <p className="field-note">还没有完成的分镜画面，请回到分镜页生成。</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="cover-export-row"><span className="muted">{anyPending ? "正在生成封面…" : anyReady ? "AI 封面已就绪，可单独重生成或下载原图" : "Grsai · GPT Image 2.6 生成 1K 封面（按张计费）"}</span>
      <button type="button" className={`button ${anyReady ? "ghost" : "primary"}`} disabled={locked || readOnly || anyPending || !shot || !(coverText || subtitle)} onClick={() => generate(["3:4", "4:3"])}>{anyPending ? "正在生成封面…" : anyReady ? "重新生成双比例封面" : "一键生成双比例封面"}</button>
    </div>
  </section>;
}
