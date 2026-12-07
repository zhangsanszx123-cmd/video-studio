"use client";
import { useRef, useState } from "react";
import { motionOptions, shotTypes, transitionOptions, type Motion, type Shot, type ShotType, type TransitionKind } from "@/lib/contracts";
import { imageDone, imageFailed, type ImageState } from "@/lib/client";
import { charsPerSecond } from "@/lib/script-check";
import { packLooks, type Pack } from "@/lib/style-packs";
import { withImageVariant } from "@/lib/image-variant";

type Props = {
  shot: Shot; index: number; count: number; ratio: string; image?: ImageState; hasTask: boolean; stale: boolean; submitting: boolean; disabled: boolean;
  onChange: (patch: Partial<Shot>) => void; onMove: (delta: -1 | 1) => void; onMerge: () => void; onSplit: (at: number) => void; onDelete: () => void;
  onGenerate: () => void; onPreview: () => void; onZoom: (url: string) => void;
  speed?: number;
  pack?: Pack;
  workbench?: boolean; onPrevious?: () => void; onNext?: () => void;
};

export default function ShotCard({ shot, index, count, ratio, image, hasTask, stale, submitting, disabled, onChange, onMove, onMerge, onSplit, onDelete, onGenerate, onPreview, onZoom, speed, pack, workbench, onPrevious, onNext }: Props) {
  const narration = useRef<HTMLTextAreaElement>(null);
  const promptDialog = useRef<HTMLDialogElement>(null);
  const [keyword, setKeyword] = useState("");
  const [keywordError, setKeywordError] = useState("");
  const seconds = shot.narration.replace(/[\s\p{P}\p{S}]/gu, "").length / charsPerSecond(speed);
  const pending = submitting || (hasTask && !imageDone(image) && !imageFailed(image));
  function addKeyword() {
    const k = keyword.trim();
    if (!k) return;
    if (!shot.narration.includes(k)) { setKeywordError("关键词必须是本镜旁白里的原词"); return; }
    if (shot.keywords.includes(k)) { setKeyword(""); return; }
    onChange({ keywords: [...shot.keywords, k].slice(-3) }); setKeyword(""); setKeywordError("");
  }
  const status = submitting ? "提交中" : !hasTask ? "待生图" : image?.status === "query_error" ? "查询暂时失败，正在重试" : imageFailed(image) ? "生图失败" : !imageDone(image) ? `生图 ${image?.progress || 0}%` : stale ? "提示词已改" : "图已就绪";
  const promptEditor = (
<label className="field prompt-box"><span>完整画面提示词{stale && <span className="chip status-warn">已修改，需重新生图</span>}</span>
        <textarea className="input" aria-label={`分镜 ${index + 1} 画面提示词`} value={shot.imagePrompt} disabled={disabled} rows={workbench ? 12 : 5} onChange={e => onChange({ imagePrompt: e.target.value })} />
      </label>
  );
  return <article className={`shot-card ${workbench ? "workbench-card" : ""}`} id={`shot-${shot.id}`} aria-label={`分镜 ${index + 1}`}>
    <div className="shot-media">
    <div className={`shot-thumb ratio-${ratio === "16:9" ? "wide" : "tall"}`}>
      {imageDone(image)
        ? <button type="button" className="thumb-button" onClick={() => onZoom(withImageVariant(image!.url!, "preview"))} aria-label={`查看分镜 ${index + 1} 大图`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local asset route */}
            <img src={withImageVariant(image!.url!, "preview")} alt="" decoding="async" />
          </button>
        : <div className="thumb-empty" role="status">{pending ? <span className="spinner" aria-hidden /> : null}<span>{image?.status === "query_error" ? "正在重查原任务，不会重新生图" : imageFailed(image) ? image?.error || "生成失败" : pending ? "正在生成画面" : "还没有画面"}</span>{pending && <progress max={100} value={image?.progress || 0} aria-label="生图进度" />}</div>}
      {workbench && <><button className="shot-arrow previous" aria-label="上一镜" disabled={index === 0} onClick={onPrevious}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg></button><button className="shot-arrow next" aria-label="下一镜" disabled={index === count - 1} onClick={onNext}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button></>}
      <span className={`chip on-media status-${imageDone(image) && !stale ? "ok" : imageFailed(image) ? "error" : "idle"}`}>{status}</span>
    </div>
    {workbench && <div className="media-actions"><button type="button" className="button ghost" onClick={onPreview}>▷ 预览画面</button><span aria-hidden>│</span><button type="button" className="button ghost" disabled={disabled || pending} onClick={onGenerate}>{submitting ? "正在提交…" : hasTask ? "↻ 重新生成" : "＋ 生成画面"}</button><span aria-hidden>│</span><button type="button" className="button ghost" onClick={() => promptDialog.current?.showModal()}>完整提示词{stale ? " · 已修改" : ""}</button></div>}
    </div>
    <div className="shot-content">
      <header className="shot-head">
        <h3>{workbench ? <><span className="shot-heading-label">镜头</span><span className="shot-heading-number">{String(index + 1).padStart(2, "0")}</span><span className="shot-heading-total">/ {String(count).padStart(2, "0")}</span><span className="shot-time"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>约 {Math.max(1, seconds).toFixed(1)} 秒</span></> : <><span className="shot-index">{index + 1}</span>{shot.shotType}<span className="muted"> · 约 {seconds.toFixed(1)} 秒{shot.emotion ? ` · ${shot.emotion}` : ""}</span></>}</h3>
        <div className="icon-toolbar" role="toolbar" aria-label={`分镜 ${index + 1} 操作`}>
          <button type="button" title="预览本镜" aria-label="预览本镜" onClick={onPreview}>▶</button>
          <button type="button" title="上移" aria-label="上移" disabled={disabled || index === 0} onClick={() => onMove(-1)}>↑</button>
          <button type="button" title="下移" aria-label="下移" disabled={disabled || index === count - 1} onClick={() => onMove(1)}>↓</button>
          <button type="button" title="与下一镜合并" aria-label="与下一镜合并" disabled={disabled || index === count - 1} onClick={onMerge}>⊕</button>
          <button type="button" title="在光标处拆成两镜" aria-label="在光标处拆分" disabled={disabled} onClick={() => onSplit(narration.current?.selectionStart ?? 0)}>✂</button>
          <button type="button" title="删除本镜" aria-label="删除本镜" className="is-danger" disabled={disabled || count <= 1} onClick={onDelete}>✕</button>
        </div>
      </header>
      <div className="shot-controls">
        <label><span>景别</span><select className="input" value={shot.shotType} disabled={disabled} onChange={e => onChange({ shotType: e.target.value as ShotType })}>{shotTypes.map(t => <option key={t}>{t}</option>)}</select></label>
        <label><span>运镜</span><select className="input" value={shot.motion} disabled={disabled} onChange={e => onChange({ motion: e.target.value as Motion })}>{Object.entries(motionOptions).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="shot-transition" title={pack ? "转场由所选风格统一" : undefined}><span>转场{pack && index > 0 ? " · 风格统一" : ""}</span><select className="input" value={index === 0 ? "cut" : pack ? packLooks[pack].transition : shot.transition} disabled={disabled || index === 0 || !!pack} onChange={e => onChange({ transition: e.target.value as TransitionKind })}>{Object.entries(transitionOptions).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </div>
      <label className="field shot-narration"><span className="editor-section-label"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z" /></svg>旁白</span><textarea ref={narration} className="input narration-input" aria-label={`分镜 ${index + 1} 旁白`} value={shot.narration} disabled={disabled} rows={Math.min(6, Math.max(workbench ? 1 : 2, Math.ceil(shot.narration.length / 32)))} onChange={e => onChange({ narration: e.target.value, keywords: shot.keywords.filter(k => e.target.value.includes(k)) })} /></label>
      {pack && packLooks[pack].emphasis && <label className="field emphasis-field"><span className="editor-section-label"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5H4v7h5v7M20 5h-5v7h5v7M4 19l5-7M15 19l5-7" /></svg>金句大字<small>屏幕中部 · 留空不显示</small></span>
        <input className="input" maxLength={24} value={shot.emphasis ?? ""} placeholder="从本镜旁白里摘一句原文" disabled={disabled} onChange={e => onChange({ emphasis: e.target.value })} />
        {!!shot.emphasis?.trim() && !shot.narration.includes(shot.emphasis.trim()) && <span className="field-error" role="alert">金句必须是本镜旁白里的原文，否则成片中不会显示</span>}
      </label>}
      <div className="keywords" aria-label="高亮关键词">
        <span className="field-caption editor-section-label"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 3 7 7-9 9H5v-7ZM5 19l-2 2h8M11 6l7 7" /></svg>字幕高亮<small>{shot.keywords.length} / 3</small></span>
        {shot.keywords.map(k => <span className="keyword" key={k}>{k}<button type="button" aria-label={`移除关键词 ${k}`} disabled={disabled} onClick={() => onChange({ keywords: shot.keywords.filter(x => x !== k) })}>×</button></span>)}
        {shot.keywords.length < 3 && <input className="keyword-input" placeholder="+ 添加" aria-label="添加关键词" value={keyword} disabled={disabled} onChange={e => { setKeyword(e.target.value); setKeywordError(""); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }} onBlur={addKeyword} />}
        {keywordError && <span className="field-error" role="alert">{keywordError}</span>}
      </div>
      {!workbench && promptEditor}

      {!workbench && <div className="shot-actions">
        <button type="button" className={`button ${!hasTask || stale || imageFailed(image) ? "secondary" : "ghost"}`} disabled={disabled || pending} onClick={onGenerate}>{submitting ? "正在提交…" : hasTask ? "重新生成画面" : "生成画面"}</button>
      </div>}
    </div>
    {workbench && <dialog ref={promptDialog} className="modal workbench-settings shot-prompt-dialog" aria-label={`镜头 ${index + 1} 完整提示词`}>
      <header className="modal-head"><h2>镜头 {String(index + 1).padStart(2, "0")} · 完整提示词</h2><button type="button" className="button ghost" onClick={() => promptDialog.current?.close()}>关闭</button></header>
      {promptEditor}
      <p className="field-note">修改会自动保存；已有画面需手动重新生成，再次生成会计费。</p>
      <div className="modal-actions"><button type="button" className="button secondary" onClick={() => promptDialog.current?.close()}>完成</button></div>
    </dialog>}
  </article>;
}
