"use client";
import { useEffect, useState } from "react";
import { captionStyles, type CaptionStyle, type RenderSettings as Settings } from "@/lib/contracts";
import { defaultRender } from "@/lib/projects";
import { renderDefaults, type Pack } from "@/lib/style-packs";
import { sfxSlotLabels, sfxSlots, type SfxSlot } from "@/lib/sfx";
import { message } from "@/lib/client";

const samples: Record<CaptionStyle, string> = { douyin: "sample-douyin", variety: "sample-variety", minimal: "sample-minimal", cinema: "sample-cinema", comic: "sample-comic", soft: "sample-soft" };

export default function RenderSettings({ value, disabled, onChange, pack }: { value: Settings; disabled: boolean; onChange: (patch: Partial<Settings>) => void; pack?: Pack }) {
  const [bgmName, setBgmName] = useState(""), [uploading, setUploading] = useState(false), [error, setError] = useState("");
  const [slotBusy, setSlotBusy] = useState<SfxSlot | "">(""), [sfxError, setSfxError] = useState("");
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
  function preview(slot: SfxSlot) {
    const id = value.sfxCustom?.[slot];
    const audio = new Audio(id ? `/api/sfx-custom/${id}` : `/api/sfx/${slot}`);
    audio.volume = Math.min(1, Math.max(0, value.sfxVolume));
    audio.play().catch(() => setSfxError("无法试听，请检查浏览器是否允许播放声音。"));
  }
  async function uploadSfx(slot: SfxSlot, file?: File) {
    if (!file) return;
    if (file.size > 1024 * 1024) { setSfxError("音效文件不能超过 1MB。"); return; }
    setSlotBusy(slot); setSfxError("");
    try {
      const form = new FormData(); form.append("file", file);
      const response = await fetch("/api/sfx-custom", { method: "POST", body: form, signal: AbortSignal.timeout(60_000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "上传失败。");
      onChange({ sfxCustom: { ...value.sfxCustom, [slot]: data.id } });
    } catch (e) { setSfxError(message(e, "上传失败。")); }
    finally { setSlotBusy(""); }
  }
  function resetSfx(slot: SfxSlot) {
    const next = { ...value.sfxCustom }; delete next[slot];
    onChange({ sfxCustom: Object.keys(next).length ? next : undefined });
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
      <label className="field"><span>字幕高度 <output>{value.captionPosition}%</output></span><input type="range" min={45} max={94} value={value.captionPosition} disabled={disabled} onChange={e => onChange({ captionPosition: Number(e.target.value) })} /></label>
    </div>
    <fieldset className="field"><legend>背景音乐</legend>
      {value.bgmId
        ? <div className="bgm-row"><span className="bgm-name" title={bgmName}>♪ {bgmName || "已上传的音乐"}</span><button type="button" className="link-button" disabled={disabled} onClick={() => onChange({ bgmId: undefined })}>移除</button></div>
        : <label className={`upload-drop ${uploading ? "is-busy" : ""}`}><input type="file" accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*" disabled={disabled || uploading} onChange={e => upload(e.target.files?.[0])} /><strong>{uploading ? "正在上传…" : "上传音乐文件"}</strong><span>MP3、M4A、WAV，30MB 以内。说话时自动压低，片尾淡出。请使用你有权使用的音乐。</span></label>}
      {value.bgmId && <label className="field"><span>音乐音量 <output>{Math.round(value.bgmVolume * 100)}%</output></span><input type="range" min={0} max={100} value={Math.round(value.bgmVolume * 100)} disabled={disabled} onChange={e => onChange({ bgmVolume: Number(e.target.value) / 100 })} /></label>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
    <fieldset className="field toggles"><legend>音效</legend>
      <label className="toggle"><input type="checkbox" checked={value.sfx} disabled={disabled} onChange={e => onChange({ sfx: e.target.checked })} /><span>音效（总开关）</span></label>
      {value.sfx && <label className="field"><span>音效音量 <output>{Math.round(value.sfxVolume * 100)}%</output></span><input type="range" min={0} max={100} value={Math.round(value.sfxVolume * 100)} disabled={disabled} onChange={e => onChange({ sfxVolume: Number(e.target.value) / 100 })} /></label>}
      {value.sfx && <>
        <label className="toggle"><input type="checkbox" checked={value.sfxTransition} disabled={disabled} onChange={e => onChange({ sfxTransition: e.target.checked })} /><span>转场音效（甩镜、闪白、故障、冲击运镜）</span></label>
        <label className="toggle"><input type="checkbox" checked={value.sfxKeyword} disabled={disabled} onChange={e => onChange({ sfxKeyword: e.target.checked })} /><span>关键词音效（少量，音高轮换）</span></label>
        <label className="toggle"><input type="checkbox" checked={value.sfxOpening} disabled={disabled} onChange={e => onChange({ sfxOpening: e.target.checked })} /><span>开场冲击（配合钩子大字）</span></label>
        <label className="toggle"><input type="checkbox" checked={value.sfxEnding} disabled={disabled} onChange={e => onChange({ sfxEnding: e.target.checked })} /><span>片尾提示音</span></label>
        <details className="sfx-library"><summary>音效库：试听与替换</summary>
          <ul className="bullet-list">{sfxSlots.map(slot => <li key={slot}>
            <strong>{sfxSlotLabels[slot]}</strong>{" "}{value.sfxCustom?.[slot] ? <span className="chip status-ok">自定义</span> : <span className="muted">内置</span>}{" "}
            <button type="button" className="link-button" onClick={() => preview(slot)}>试听</button>{" "}
            <label className="link-button"><input type="file" hidden accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*" disabled={disabled || !!slotBusy} onChange={e => { uploadSfx(slot, e.target.files?.[0]); e.target.value = ""; }} />{slotBusy === slot ? "上传中…" : "上传替换"}</label>
            {value.sfxCustom?.[slot] && <>{" "}<button type="button" className="link-button" disabled={disabled} onClick={() => resetSfx(slot)}>恢复内置</button></>}
          </li>)}</ul>
          <p className="field-note">自定义音效限 MP3、M4A、WAV、AAC、OGG，1MB、3 秒以内，建议 1.5 秒内（超出会被截断）。关键词音效用你的文件时，音高不会轮换。请使用你有权使用的音频。</p>
        </details>
        {sfxError && <p className="field-error" role="alert">{sfxError}</p>}
      </>}
    </fieldset>
    <fieldset className="field toggles"><legend>包装</legend>
      <label className="toggle"><input type="checkbox" checked={value.showHook} disabled={disabled} onChange={e => onChange({ showHook: e.target.checked })} /><span>{pack ? "开场标题大字（条带揭示开场始终保留）" : "开头钩子大字，之后收为顶部标题条"}</span></label>
      <label className="toggle"><input type="checkbox" checked={value.showProgress} disabled={disabled} onChange={e => onChange({ showProgress: e.target.checked })} /><span>顶部进度条</span></label>
      <label className="toggle"><input type="checkbox" checked={value.showEndCard} disabled={disabled} onChange={e => onChange({ showEndCard: e.target.checked })} /><span>片尾关注卡（2 秒）</span></label>
      <label className="field"><span>顶部水印 / 声明文字（留空不显示）</span><input className="input" maxLength={30} value={value.watermark ?? ""} placeholder="例如：仅代表个人观点" disabled={disabled} onChange={e => onChange({ watermark: e.target.value })} /></label>
    </fieldset>
    <button type="button" className="link-button" disabled={disabled} onClick={() => onChange({ ...defaultRender, ...renderDefaults(pack), bgmId: value.bgmId, sfxCustom: undefined })}>恢复{pack ? "本风格的" : ""}默认设置</button>
  </section>;
}
