"use client";
import { useId, useState } from "react";
import { useProject } from "./project-provider";
import { api, message } from "@/lib/client";
import { narrationBasis, normalizePublishCopy, parseHashtags, publishText, titleLimits, type PublishCopy } from "@/lib/publish-copy";

export default function PublishCopyPanel() {
  const { project, update, locked, readOnly } = useProject();
  const descriptionId = useId();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState("");
  const [tagDraft, setTagDraft] = useState<string | null>(null);
  const copy = project.publish;
  const text = project.shots.map(s => s.narration).join("").trim();
  const platform = project.config.platform || "抖音", limit = titleLimits[platform];
  const basis = narrationBasis(text);
  const outdated = !!copy?.basis && copy.basis !== basis;
  const selected = copy && copy.selected !== undefined && copy.selected < copy.titles.length ? copy.selected : 0;
  const set = (patch: Partial<PublishCopy>) => copy && update({ publish: { ...copy, ...patch } });

  async function generate() {
    if (busy || readOnly) return;
    if (copy && !window.confirm("重新生成会覆盖当前的标题、简介和标签（包括你手动改过的内容），继续？")) return;
    setBusy(true); setError("");
    try {
      const next = await api<PublishCopy>("/api/publish-copy", { json: { text, title: project.meta.title, hook: project.meta.hook, platform, genre: project.config.genre, storyboardModel: project.config.storyboardModel }, timeout: 150_000 });
      update({ publish: { ...normalizePublishCopy(next), selected: 0, basis } });
      setTagDraft(null);
    } catch (e) { setError(message(e, "生成发布文案失败。")); }
    finally { setBusy(false); }
  }
  async function write(label: string, value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(label); setTimeout(() => setCopied(""), 1500); }
    catch { setError("复制失败，请手动选中文字复制。"); }
  }
  function setTitle(i: number, value: string) { if (copy) set({ titles: copy.titles.map((t, j) => j === i ? value : t) }); }

  return <section className="surface publish-copy settings-stack" aria-label="发布文案">
    <header className="publish-section-head"><div><h2>发布文案</h2><p>{platform} · 标题最多 {limit} 字</p></div>{copy && <button type="button" className="button ghost" disabled={busy || locked || readOnly || !text} onClick={generate}>{busy ? "正在生成…" : "重新生成"}</button>}</header>
    <div className="publish-copy-editor">
    {outdated && <div className="banner is-warn" role="status">旁白在生成文案后修改过，文案可能已经过时，可以点“重新生成”。</div>}
    {copy && <>
      <fieldset className="field publish-titles"><legend>发布标题 <span className="muted">选用一条，可直接编辑</span></legend>
        {copy.titles.map((title, i) => {
          const length = Array.from(title).length;
          return <div key={i} className={`publish-title-row ${selected === i ? "is-selected" : ""}`}>
            <input type="radio" name="publish-title" aria-label={`选用标题 ${i + 1}`} checked={selected === i} disabled={locked || readOnly} onChange={() => set({ selected: i })} />
            <input className="input" value={title} disabled={locked || readOnly} maxLength={80} onChange={e => setTitle(i, e.target.value)} aria-label={`标题 ${i + 1}`} />
            <span className={length > limit ? "field-error" : "muted"}>{length}/{limit}</span>
            <button type="button" className="link-button" onClick={() => write(`t${i}`, title)}>{copied === `t${i}` ? "已复制" : "复制"}</button>
          </div>;
        })}
      </fieldset>
      <label htmlFor={descriptionId} className="field publish-description"><span>发布简介 <output>{Array.from(copy.description).length}/300</output></span><textarea id={descriptionId} className="input" rows={4} maxLength={300} value={copy.description} disabled={locked || readOnly} onChange={e => set({ description: e.target.value })} /></label>
      <label className="field"><span>话题标签 <small className="muted">空格分隔，最多 8 个</small></span>
        <input className="input" value={tagDraft ?? copy.hashtags.map(t => `#${t}`).join(" ")} disabled={locked || readOnly}
          onChange={e => setTagDraft(e.target.value)} onBlur={() => { if (tagDraft !== null) { set({ hashtags: parseHashtags(tagDraft) }); setTagDraft(null); } }} />
      </label>
    </>}
    {!copy && <div className="publish-copy-empty"><div><h3>写好发布前的最后几句话</h3><p>根据当前旁白生成 5 个备选标题、简介和话题标签。</p><button type="button" className="button primary" disabled={busy || locked || readOnly || !text} onClick={generate}>{busy ? "正在生成…" : "生成发布文案"}</button><small>会调用文本模型，生成后可继续编辑。</small></div></div>}
    {error && <p className="field-error" role="alert">{error}</p>}
    </div>
    {copy && <div className="publish-copy-actions"><span className="muted">标题、简介和标签一起复制</span><button type="button" className="button primary" onClick={() => write("all", publishText({ ...copy, selected, hashtags: tagDraft === null ? copy.hashtags : parseHashtags(tagDraft) }))}>{copied === "all" ? "已复制" : "复制发布文案"}</button></div>}
  </section>;
}
