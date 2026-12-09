"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/components/project-provider";
import StylePicker from "@/components/style-picker";
import { imageModels, normalizeImageModel, supportsHighResolution, type ImageModel } from "@/lib/image-models";
import { genres, platforms, type StudioConfig } from "@/lib/contracts";
import { checkScript, normalizeSpeed, SPEECH_SPEED } from "@/lib/script-check";
import { applyStyle } from "@/lib/style-packs";

// Simple interface symbols, rather than platform brand marks.
const optionIcons: Record<string, string> = {
  抖音: "M10 17V4l9-2v13M10 8l9-2M10 17c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 1 3 2Zm9-2c0 2-2 3-4 3s-3-1-3-2 2-3 4-3 3 1 3 2Z",
  视频号: "m9 5 11 7-11 7V5ZM4 5v14",
  小红书: "M4 4h16v16H4V4Zm4 0v16M11 8h6m-6 4h6",
  B站: "m8 2 4 4 4-4M3 6h18v15H3V6Zm4 5v4m10-4v4M9 18h6",
  知识: "M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15",
  情感: "M20 5c-2-2-5-1-8 2-3-3-6-4-8-2-4 4 0 9 8 15 8-6 12-11 8-15Z",
  故事: "M5 3h14v18H5V3Zm4 5h6m-6 4h6m-6 4h4",
  带货: "M3 7h18l-2 14H5L3 7Zm5 0V6a4 4 0 0 1 8 0v1",
  观点: "M21 11a8 8 0 0 1-8 8H8l-5 3V11a9 9 0 0 1 18 0ZM7 10h10M7 14h6",
};

function Segmented<T extends string>({ label, value, options, disabled, onChange, className = "" }: { label: string; value: T; options: readonly { value: T; label: string; hint?: string }[]; disabled: boolean; onChange: (v: T) => void; className?: string }) {
  return <fieldset className={`field ${className}`}><legend>{label}</legend><div className="segmented">{options.map(o => <button key={o.value} type="button" aria-pressed={value === o.value} disabled={disabled} onClick={() => onChange(o.value)}>{optionIcons[o.value] && <svg className="setup-option-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={optionIcons[o.value]} /></svg>}{o.hint && <span className={`ratio-icon ${o.value === "16:9" ? "is-landscape" : "is-portrait"}`} aria-hidden />}<span>{o.label}</span>{o.hint && <small>{o.hint}</small>}</button>)}</div></fieldset>;
}

function ScriptCheck({ text, report }: { text: string; report: ReturnType<typeof checkScript> }) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(e: PointerEvent) { if (panel.current && !panel.current.contains(e.target as Node)) panel.current.open = false; }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && panel.current?.open) { panel.current.open = false; panel.current.querySelector("summary")?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, []);
  const score = text.trim() ? `${report.score}/4` : "—";
  return <details ref={panel} className={`script-check is-${report.score >= 3 ? "good" : "warn"}`}>
    <summary><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10v1" /></svg><span>文案体检</span><span className="check-score">{score}</span></summary>
    <section className="script-check-panel" aria-label="文案体检结果">
      <header><h3>文案体检</h3><button type="button" className="check-close" aria-label="关闭文案体检" onClick={() => { if (panel.current) { panel.current.open = false; panel.current.querySelector("summary")?.focus(); } }}>×</button></header>
      {text.trim() ? <ul className="checklist">{report.checks.map(c => <li key={c.tip} className={c.ok ? "is-ok" : "is-warn"}><strong>{c.label}</strong>{!c.ok && <p>{c.tip}</p>}</li>)}</ul> : <p>输入文案后，可检查开头、句子长度、结尾引导和时长。</p>}
      <p className="check-disclaimer">仅供参考，不影响进入下一步。</p>
    </section>
  </details>;
}

export default function Setup() {
  const { project, update, save, saveState, locked, readOnly } = useProject();
  const router = useRouter();
  const [error, setError] = useState("");
  const [moving, setMoving] = useState(false);
  const config = project.config;
  const disabled = locked || moving || readOnly;
  const setConfig = (patch: Partial<StudioConfig>) => update(p => ({ config: { ...p.config, ...patch } }));
  const speed = normalizeSpeed(config.speechSpeed);
  const setSpeed = (value: number) => update(p => ({ config: { ...p.config, speechSpeed: normalizeSpeed(value) }, ...(p.speechId ? { speechStale: true } : {}) }));
  const report = checkScript(project.text, config.platform, config.speechSpeed);
  function chooseStyle(style: string) {
    update(p => applyStyle(p, style));
  }
  async function next() {
    if (readOnly) { router.push(`/projects/${project.id}/storyboard`); return; }
    if (!project.text.trim()) { setError("请先输入文案。"); return; }
    setMoving(true); setError("");
    try { update({ step: 2 }); await save(); router.push(`/projects/${project.id}/storyboard`); }
    catch { setError("项目尚未保存成功，请重试。"); }
    finally { setMoving(false); }
  }
  const saveLabel = readOnly ? "公开项目 · 仅作者可编辑" : { saved: "修改已自动保存", dirty: "有未保存的修改", saving: "正在保存…", failed: "保存失败，请重试" }[saveState];
  return <div className="page setup-page manual-setup-page">
    <div className="page-head setup-heading"><span className="setup-step-mark" aria-hidden="true">01</span><h1>文案<span className="setup-title-join">与</span><span className="setup-title-accent">方向</span></h1><p>写好文案，选定画面风格，开始制作你的视频。</p></div>
    <div className="setup-layout">
      <section className="surface script-editor" aria-label="文案编辑">
        <header className="script-toolbar"><label htmlFor="project-script"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h6M9 11h6M9 15h4" /></svg>口播文案</label><span className="script-preserve">逐字保留原文</span><ScriptCheck text={project.text} report={report} /></header>
        <div className="script-writing-area"><textarea id="project-script" className="script-textarea" value={project.text} maxLength={10000} disabled={disabled} onChange={e => update({ text: e.target.value })} placeholder={"在这里粘贴或写下你的口播文案…\n\n拆分分镜时会逐字保留原文，不会改写。"} /><div className="script-meta"><span>{report.chars.toLocaleString()} 字</span><span>预计 {Math.round(report.seconds)} 秒</span><span>{project.text.length.toLocaleString()} / 10,000</span></div></div>
      </section>
      <aside className="surface setup-settings" aria-labelledby="setup-settings-title">
        <h2 id="setup-settings-title"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M3 6h18M3 12h18M3 18h18" /><circle cx="8" cy="6" r="2" fill="var(--surface)" /><circle cx="16" cy="12" r="2" fill="var(--surface)" /><circle cx="10" cy="18" r="2" fill="var(--surface)" /></svg>制作设置</h2>
        <Segmented label="发布平台" value={config.platform || "抖音"} disabled={disabled} options={platforms.map(p => ({ value: p, label: p }))} onChange={platform => setConfig({ platform })} />
        <Segmented label="内容类型" value={config.genre || "知识"} disabled={disabled} options={genres.map(g => ({ value: g, label: g }))} onChange={genre => setConfig({ genre })} />
        <Segmented className="ratio-options" label="画面比例" value={config.ratio} disabled={disabled} options={[{ value: "16:9", label: "横屏", hint: "16:9" }, { value: "9:16", label: "竖屏", hint: "9:16" }] as const} onChange={ratio => setConfig({ ratio })} />
        <StylePicker value={config.style} disabled={disabled} onChange={chooseStyle} />
        <div className="setup-detail-grid">
          <label className="field"><span>分镜密度</span><select className="input" value={config.shotDensity || "标准"} disabled={disabled} onChange={e => setConfig({ shotDensity: e.target.value as StudioConfig["shotDensity"] })}><option value="精简">精简 · 约60字一镜</option><option value="标准">标准 · 约35字一镜</option><option value="细致">细致 · 约20字一镜</option></select></label>
          <label className="field"><span>运镜力度</span><select className="input" value={config.pace} disabled={disabled} onChange={e => setConfig({ pace: e.target.value as StudioConfig["pace"] })}><option value="紧凑">紧凑</option><option value="标准">舒缓</option></select></label>
        </div>
        <label className="field"><span>生图模型</span><select className="input" value={normalizeImageModel(config.imageModel)} disabled={disabled} onChange={e => { const imageModel = e.target.value as ImageModel; setConfig({ imageModel, ...(!supportsHighResolution(imageModel) ? { imageResolution: "1k" } : {}) }); }}>{imageModels.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <Segmented label="图片清晰度" value={config.imageResolution || "1k"} disabled={disabled} options={(supportsHighResolution(config.imageModel) ? [{ value: "1k", label: "1K" }, { value: "2k", label: "2K" }, { value: "4k", label: "4K" }] : [{ value: "1k", label: "1K" }]) as { value: "1k" | "2k" | "4k"; label: string }[]} onChange={imageResolution => setConfig({ imageResolution })} />
        <label className="field setup-speed"><span>配音语速 <output>{speed.toFixed(2)}x</output></span><input type="range" min={SPEECH_SPEED.min} max={SPEECH_SPEED.max} step={SPEECH_SPEED.step} value={speed} disabled={disabled} onChange={e => setSpeed(Number(e.target.value))} aria-label="配音语速" /><span className="speed-scale"><span>{SPEECH_SPEED.min.toFixed(2)}x</span><span>{SPEECH_SPEED.max.toFixed(2)}x</span></span></label>
      </aside>
    </div>
    <footer className="setup-actions"><div className="setup-actions-inner"><span className={`setup-save is-${saveState}`} role="status"><span aria-hidden>{saveState === "saved" ? "✓" : saveState === "failed" ? "!" : "·"}</span>{saveLabel}</span>{error && <span className="field-error" role="alert">{error}</span>}<span className="setup-summary">{config.ratio === "16:9" ? "横屏" : "竖屏"} {config.ratio} <span aria-hidden>·</span> {config.style}</span><button className="button primary large" disabled={locked || moving || (!readOnly && !project.text.trim())} onClick={next}>{moving ? "正在保存…" : "下一步：制作分镜"}<span aria-hidden>→</span></button></div></footer>
  </div>;
}
