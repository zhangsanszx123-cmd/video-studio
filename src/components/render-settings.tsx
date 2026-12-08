"use client";
import { useEffect, useId, useRef, useState } from "react";
import { captionStyles, type CaptionStyle, type RenderSettings as Settings } from "@/lib/contracts";
import { defaultRender, newProjectRenderDefaults } from "@/lib/projects";
import { defaultBgm } from "@/lib/bgm-preset";
import { renderDefaults, type Pack } from "@/lib/style-packs";
import { resolveSfxEnabled, sfxSlotDescriptions, sfxSlotLabels, sfxSlots, sfxPreviewUrl, type SfxSlot } from "@/lib/sfx";
import type { ReactNode } from "react";
import { message } from "@/lib/client";
import { captionFonts, normalizeCaptionFont, type CaptionFont } from "@/lib/caption-fonts";

const samples: Record<CaptionStyle, string> = { douyin: "sample-douyin", variety: "sample-variety", minimal: "sample-minimal", cinema: "sample-cinema", comic: "sample-comic", soft: "sample-soft" };

export default function RenderSettings({ value, disabled: busyDisabled, onChange, pack, tabbed = false, voiceControls, readOnly = false, publicProjectId }: { value: Settings; disabled: boolean; onChange: (patch: Partial<Settings>) => void; pack?: Pack; tabbed?: boolean; voiceControls?: ReactNode; readOnly?: boolean; publicProjectId?: string }) {
  const disabled = busyDisabled || readOnly;
  const [tab, setTab] = useState("captions");
  const tabId = useId();
  const enabledSounds = resolveSfxEnabled(value);
  const sfxDialog = useRef<HTMLDialogElement>(null);
  const audition = useRef<HTMLAudioElement | null>(null);
  const stopAudition = () => { audition.current?.pause(); audition.current = null; };
  useEffect(() => () => { audition.current?.pause(); }, []);
  const tabs = [{ id: "captions", label: "字幕" }, { id: "sound", label: "声音" }, { id: "packaging", label: "包装" }];
  const panel = (id: string) => tabbed ? { role: "tabpanel", id: `${tabId}-${id}-panel`, "aria-labelledby": `${tabId}-${id}`, hidden: tab !== id, tabIndex: 0 } : {};
  const [bgmName, setBgmName] = useState(""), [uploading, setUploading] = useState(false), [error, setError] = useState("");
  const musicLabel = value.bgmId === defaultBgm.id ? defaultBgm.name : bgmName || "已上传的音乐";
  const [slotBusy, setSlotBusy] = useState<SfxSlot | "">(""), [sfxError, setSfxError] = useState("");
  useEffect(() => {
    if (!value.bgmId || value.bgmId === defaultBgm.id) return;
    let cancelled = false;
    fetch(publicProjectId ? `/api/public/projects/${publicProjectId}/data/bgm` : `/api/bgm/${value.bgmId}?format=json`).then(r => r.ok ? r.json() : null).then(d => { if (!cancelled) setBgmName(d?.name || "已上传的音乐"); }).catch(() => {});
    return () => { cancelled = true; };
  }, [value.bgmId, publicProjectId]);
  async function upload(file?: File) {
    if (readOnly || !file) return;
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
    stopAudition();
    const id = value.sfxCustom?.[slot];
    const audio = new Audio(id ? publicProjectId ? `/api/public/projects/${publicProjectId}/media/sfx?slot=${slot}` : `/api/sfx-custom/${id}` : sfxPreviewUrl(slot));
    audition.current = audio;
    audio.volume = Math.min(1, Math.max(0, value.sfxVolume));
    audio.play().catch(() => setSfxError("无法试听，请检查浏览器是否允许播放声音。"));
  }
  async function uploadSfx(slot: SfxSlot, file?: File) {
    if (readOnly || !file) return;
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
  return <section className={`surface settings-stack ${tabbed ? "export-settings" : ""}`} aria-label="成片设置">
    <h2>成片设置</h2>
    {tabbed && <div className="export-tabs" role="tablist" aria-label="成片设置分类">{tabs.map((item, index) => <button key={item.id} type="button" role="tab" id={`${tabId}-${item.id}`} aria-controls={`${tabId}-${item.id}-panel`} aria-selected={tab === item.id} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={e => {
      const next = e.key === "ArrowRight" ? (index + 1) % tabs.length : e.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault(); setTab(tabs[next].id); document.getElementById(`${tabId}-${tabs[next].id}`)?.focus();
    }}>{item.label}</button>)}</div>}
    <div className="render-panel" {...panel("captions")}>
    <fieldset className="field"><legend>字幕样式</legend>
      <div className="caption-styles">{(Object.keys(captionStyles) as CaptionStyle[]).map(k => <button key={k} type="button" aria-pressed={value.captionStyle === k} disabled={disabled} onClick={() => onChange({ captionStyle: k })}>
        <span className={`caption-sample ${samples[k]}`}>看穿<em>人心</em></span><small>{captionStyles[k]}</small>
      </button>)}</div>
    </fieldset>
    <label className="field"><span>字体</span><select aria-label="字体" className="input" value={normalizeCaptionFont(value.captionFont)} disabled={disabled} onChange={e => onChange({ captionFont: e.target.value as CaptionFont })}>{(Object.keys(captionFonts) as CaptionFont[]).map(font => <option key={font} value={font}>{captionFonts[font].label}</option>)}</select></label>
    <div className="field-grid">
      <label className="field"><span>字号 <output>{value.captionSize}</output></span><input type="range" min={40} max={110} value={value.captionSize} disabled={disabled} onChange={e => onChange({ captionSize: Number(e.target.value) })} /></label>
      <label className="field"><span>字幕高度 <output>{value.captionPosition}%</output></span><input type="range" min={45} max={94} value={value.captionPosition} disabled={disabled} onChange={e => onChange({ captionPosition: Number(e.target.value) })} /></label>
    </div>
    </div>
    <div className={`render-panel ${tabbed ? "sound-panel" : ""}`} {...panel("sound")}>
    {voiceControls}
    <fieldset className="field sound-section"><legend>背景音乐</legend>
      {value.bgmId
        ? <div className="bgm-row"><span className="bgm-name" title={musicLabel}>♪ {musicLabel}</span><button type="button" className="link-button" disabled={disabled} onClick={() => onChange({ bgmId: undefined })}>移除</button></div>
        : <><label className={`upload-drop ${uploading ? "is-busy" : ""}`}><input type="file" accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*" disabled={disabled || uploading} onChange={e => upload(e.target.files?.[0])} /><strong>{uploading ? "正在上传…" : "上传音乐文件"}</strong><span>MP3、M4A、WAV，30MB 以内。说话时自动压低，片尾淡出。请使用你有权使用的音乐。</span></label>
          <button type="button" className="link-button" disabled={disabled || uploading} onClick={() => onChange({ bgmId: defaultBgm.id, bgmVolume: newProjectRenderDefaults.bgmVolume })}>使用默认音乐</button></>}
      {value.bgmId && <label className="field sound-volume"><span>音乐音量 <output>{Math.round(value.bgmVolume * 100)}%</output></span><input aria-label="音乐音量" type="range" min={0} max={100} value={Math.round(value.bgmVolume * 100)} disabled={disabled} onChange={e => onChange({ bgmVolume: Number(e.target.value) / 100 })} /></label>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
    <fieldset className="field toggles sound-section sound-effects"><legend className={tabbed ? "sound-sr-only" : ""}>音效</legend>
      <label className="toggle sound-master"><input aria-label="音效总开关" type="checkbox" checked={value.sfx} disabled={disabled} onChange={e => onChange({ sfx: e.target.checked })} /><span>{tabbed ? "音效" : "音效（总开关）"}</span></label>
      {value.sfx && <label className="field sound-volume"><span>音效音量 <output>{Math.round(value.sfxVolume * 100)}%</output></span><input aria-label="音效音量" type="range" min={0} max={100} value={Math.round(value.sfxVolume * 100)} disabled={disabled} onChange={e => onChange({ sfxVolume: Number(e.target.value) / 100 })} /></label>}
      {value.sfx && <>
        <button type="button" className="sound-settings-entry" aria-haspopup="dialog" disabled={busyDisabled} onClick={() => sfxDialog.current?.showModal()}><span>音效设置</span><span className="muted">{Object.values(enabledSounds).filter(Boolean).length} 项开启 <span aria-hidden="true">↗</span></span></button>
        <dialog ref={sfxDialog} className="modal sfx-dialog" aria-labelledby={`${tabId}-sfx-title`} onClose={stopAudition} onClick={e => {
          if (e.target !== e.currentTarget) return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) e.currentTarget.close();
        }}>
        <header className="modal-head"><h2 id={`${tabId}-sfx-title`}>音效设置</h2><button type="button" className="button ghost" onClick={() => sfxDialog.current?.close()}>关闭</button></header>
        <div className="sfx-dialog-body">
        <p className="field-note">每项音效独立控制，所有风格遵循相同规则。开启后在对应画面事件出现时播放；没有对应事件时不播放，密集切镜会适当间隔。</p>
          <ul className="sfx-list">{sfxSlots.map(slot => <li key={slot}>
            <label className="toggle sfx-item-toggle"><input type="checkbox" checked={enabledSounds[slot]} disabled={disabled} aria-describedby={`${tabId}-sfx-${slot}-description`} onChange={e => onChange({ sfxEnabled: { ...enabledSounds, [slot]: e.target.checked } })} /><span><strong>{sfxSlotLabels[slot]}</strong></span></label>
            <div className="sfx-item-actions">{value.sfxCustom?.[slot] ? <span className="chip status-ok">自定义</span> : <span className="muted">内置</span>}{" "}
            <button type="button" className="link-button" aria-label={`试听${sfxSlotLabels[slot]}`} onClick={() => preview(slot)}>试听</button>{" "}
            <label className="link-button"><input type="file" hidden accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*" disabled={disabled || !!slotBusy} onChange={e => { uploadSfx(slot, e.target.files?.[0]); e.target.value = ""; }} />{slotBusy === slot ? "上传中…" : "上传替换"}</label>
            {value.sfxCustom?.[slot] && <>{" "}<button type="button" className="link-button" disabled={disabled} onClick={() => resetSfx(slot)}>恢复内置</button></>}
            </div>
            <p className="sfx-item-description" id={`${tabId}-sfx-${slot}-description`}>{sfxSlotDescriptions[slot]}</p>
          </li>)}</ul>
          <p className="field-note">自定义音效限 MP3、M4A、WAV、AAC、OGG，1MB、3 秒以内，建议 1.5 秒内（超出会被截断）。上传仅替换本项目对应音效，不会改变开关状态。请使用你有权使用的音频。</p>
        {sfxError && <p className="field-error" role="alert">{sfxError}</p>}
        </div>
        <footer className="modal-actions"><button type="button" className="button secondary" onClick={() => sfxDialog.current?.close()}>完成</button></footer>
        </dialog>
      </>}
    </fieldset>
    </div>
    <div className="render-panel" {...panel("packaging")}>
    <fieldset className="field toggles"><legend>包装</legend>
      <label className="toggle"><input type="checkbox" checked={value.showHook} disabled={disabled} onChange={e => onChange({ showHook: e.target.checked })} /><span>{pack ? "开场标题大字（条带揭示开场始终保留）" : "开头钩子大字"}</span></label>
      <label className="toggle"><input type="checkbox" checked={value.showProgress} disabled={disabled} onChange={e => onChange({ showProgress: e.target.checked })} /><span>顶部进度条</span></label>
      <label className="toggle"><input type="checkbox" checked={value.showEndCard} disabled={disabled} onChange={e => onChange({ showEndCard: e.target.checked })} /><span>片尾关注卡（2 秒）</span></label>
      <label className="field"><span>顶部水印 / 声明文字（留空不显示）</span><input className="input" maxLength={30} value={value.watermark ?? ""} placeholder="例如：仅代表个人观点" disabled={disabled} onChange={e => onChange({ watermark: e.target.value })} /></label>
    </fieldset>
    </div>
    {tabbed && tab !== "sound" && <p className="field-note">调整后可在实时预览中查看。</p>}
    <button type="button" className="link-button" disabled={disabled} onClick={() => onChange({ ...defaultRender, ...renderDefaults(pack), ...newProjectRenderDefaults, sfxEnabled: resolveSfxEnabled({ ...defaultRender, ...newProjectRenderDefaults }), bgmId: value.bgmId, sfxCustom: undefined })}>恢复{pack ? "本风格的" : ""}默认设置</button>
  </section>;
}
