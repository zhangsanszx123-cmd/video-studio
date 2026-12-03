"use client";
import { useEffect, useState } from "react";
import { captionStyles, type CaptionStyle, type RenderSettings as Settings } from "@/lib/contracts";
import { defaultRender } from "@/lib/projects";
import { message } from "@/lib/client";

const samples: Record<CaptionStyle, string> = { douyin: "sample-douyin", variety: "sample-variety", minimal: "sample-minimal", cinema: "sample-cinema" };

export default function RenderSettings({ value, disabled, onChange }: { value: Settings; disabled: boolean; onChange: (patch: Partial<Settings>) => void }) {
  const [bgmName, setBgmName] = useState(""), [uploading, setUploading] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    if (!value.bgmId) return;
    let cancelled = false;
    fetch(`/api/bgm/${value.bgmId}?format=json`).then(r => r.ok ? r.json() : null).then(d => { if (!cancelled) setBgmName(d?.name || "已上传的音乐"); }).catch(() => {});
    return () => { cancelled = true; };
  }, [value.bgmId]);
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) { setError("音乐文件不能超过 30MB。"); return; }
    setUploading(true); setError("");
    try {
      const form = new FormData(); form.append("file", file);
      const response = await fetch("/api/bgm", { method: "POST", body: form, signal: AbortSignal.timeout(120_000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "上传失败。");
      setBgmName(data.name); onChange({ bgmId: data.id });
    } catch (e) { setError(message(e, "上传失败。")); }
    finally { setUploading(false); }
  }
  return <section className="surface settings-stack" aria-label="成片设置">
    <h2>成片设置</h2>
    <fieldset className="field"><legend>字幕样式</legend>
      <div className="caption-styles">{(Object.keys(captionStyles) as CaptionStyle[]).map(k => <button key={k} type="button" aria-pressed={value.captionStyle === k} disabled={disabled} onClick={() => onChange({ captionStyle: k })}>
        <span className={`caption-sample ${samples[k]}`}>看穿<em>人心</em></span><small>{captionStyles[k]}</small>
      </button>)}</div>
    </fieldset>
    <div className="field-grid">
      <label className="field"><span>字号 <output>{value.captionSize}</output></span><input type="range" min={40} max={110} value={value.captionSize} disabled={disabled} onChange={e => onChange({ captionSize: Number(e.target.value) })} /></label>
      <label className="field"><span>字幕高度 <output>{value.captionPosition}%</output></span><input type="range" min={45} max={88} value={value.captionPosition} disabled={disabled} onChange={e => onChange({ captionPosition: Number(e.target.value) })} /></label>
    </div>
    <fieldset className="field"><legend>背景音乐</legend>
      {value.bgmId
        ? <div className="bgm-row"><span className="bgm-name" title={bgmName}>♪ {bgmName || "已上传的音乐"}</span><button type="button" className="link-button" disabled={disabled} onClick={() => onChange({ bgmId: undefined })}>移除</button></div>
        : <label className={`upload-drop ${uploading ? "is-busy" : ""}`}><input type="file" accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*" disabled={disabled || uploading} onChange={e => upload(e.target.files?.[0])} /><strong>{uploading ? "正在上传…" : "上传音乐文件"}</strong><span>MP3、M4A、WAV，30MB 以内。说话时自动压低，片尾淡出。请使用你有权使用的音乐。</span></label>}
      {value.bgmId && <label className="field"><span>音乐音量 <output>{Math.round(value.bgmVolume * 100)}%</output></span><input type="range" min={0} max={100} value={Math.round(value.bgmVolume * 100)} disabled={disabled} onChange={e => onChange({ bgmVolume: Number(e.target.value) / 100 })} /></label>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
    <fieldset className="field toggles"><legend>音效</legend>
      <label className="toggle"><input type="checkbox" checked={value.sfx} disabled={disabled} onChange={e => onChange({ sfx: e.target.checked })} /><span>转场呼啸声、重音和片尾提示音（程序合成，无版权问题）</span></label>
      {value.sfx && <label className="field"><span>音效音量 <output>{Math.round(value.sfxVolume * 100)}%</output></span><input type="range" min={0} max={100} value={Math.round(value.sfxVolume * 100)} disabled={disabled} onChange={e => onChange({ sfxVolume: Number(e.target.value) / 100 })} /></label>}
    </fieldset>
    <fieldset className="field toggles"><legend>包装</legend>
      <label className="toggle"><input type="checkbox" checked={value.showHook} disabled={disabled} onChange={e => onChange({ showHook: e.target.checked })} /><span>开头钩子大字，之后收为顶部标题条</span></label>
      <label className="toggle"><input type="checkbox" checked={value.showProgress} disabled={disabled} onChange={e => onChange({ showProgress: e.target.checked })} /><span>顶部进度条</span></label>
      <label className="toggle"><input type="checkbox" checked={value.showEndCard} disabled={disabled} onChange={e => onChange({ showEndCard: e.target.checked })} /><span>片尾关注卡（2 秒）</span></label>
    </fieldset>
    <button type="button" className="link-button" disabled={disabled} onClick={() => onChange({ ...defaultRender, bgmId: value.bgmId })}>恢复默认设置</button>
  </section>;
}
