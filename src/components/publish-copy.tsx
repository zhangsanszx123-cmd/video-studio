"use client";
import { useState } from "react";
import { useProject } from "./project-provider";
import { api, message } from "@/lib/client";
import { narrationBasis, normalizePublishCopy, parseHashtags, publishText, titleLimits, type PublishCopy } from "@/lib/publish-copy";

export default function PublishCopyPanel() {
  const { project, update, locked } = useProject();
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
    if (busy) return;
    if (copy && !window.confirm("重新生成会覆盖当前的标题、简介和标签（包括你手动改过的内容），继续？")) return;
    setBusy(true); setError("");
    try {
      const next = await api<PublishCopy>("/api/publish-copy", { json: { text, title: project.meta.title, hook: project.meta.hook, platform, genre: project.config.genre }, timeout: 150_000 });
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
    <h2>发布文案 <small className="muted">{platform} · 标题上限 {limit} 字</small></h2>
    {outdated && <div className="banner is-warn" role="status">旁白在生成文案后修改过，文案可能已经过时，可以点“重新生成”。</div>}
    {copy && <>
      <fieldset className="field"><legend>标题（选中的会用于“复制全部”）</legend>
        {copy.titles.map((title, i) => {
          const length = Array.from(title).length;
          return <div key={i} className="publish-title-row">
            <input type="radio" name="publish-title" aria-label={`选用标题 ${i + 1}`} checked={selected === i} disabled={locked} onChange={() => set({ selected: i })} />
            <input className="input" value={title} disabled={locked} maxLength={80} onChange={e => setTitle(i, e.target.value)} aria-label={`标题 ${i + 1}`} />
            <span className={length > limit ? "field-error" : "muted"}>{length}/{limit}</span>
            <button type="button" className="link-button" onClick={() => write(`t${i}`, title)}>{copied === `t${i}` ? "已复制" : "复制"}</button>
          </div>;
        })}
      </fieldset>
      <label className="field"><span>简介 <output>{Array.from(copy.description).length}/300</output></span><textarea className="input" rows={4} maxLength={300} value={copy.description} disabled={locked} onChange={e => set({ description: e.target.value })} /></label>
      <label className="field"><span>话题标签（空格分隔，最多 8 个）</span>
        <input className="input" value={tagDraft ?? copy.hashtags.map(t => `#${t}`).join(" ")} disabled={locked}
          onChange={e => setTagDraft(e.target.value)} onBlur={() => { if (tagDraft !== null) { set({ hashtags: parseHashtags(tagDraft) }); setTagDraft(null); } }} />
      </label>
      <button type="button" className="button secondary block" onClick={() => write("all", publishText({ ...copy, selected }))}>{copied === "all" ? "已复制" : "复制 选中标题 + 简介 + 标签"}</button>
    </>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <button type="button" className="button ghost block" disabled={busy || locked || !text} onClick={generate}>{busy ? "正在生成…" : copy ? "重新生成" : "生成发布文案"}</button>
    <p className="field-note">按{platform}平台风格生成 5 个备选标题、简介和话题标签，会调用文本模型。标题、简介、标签都可以直接修改。</p>
  </section>;
}
