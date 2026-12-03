"use client";
import { useState } from "react";
import { useProject } from "./project-provider";
import { api, message } from "@/lib/client";
import { normalizePublishCopy, publishText, type PublishCopy } from "@/lib/publish-copy";

export default function PublishCopyPanel() {
  const { project, update, locked } = useProject();
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState("");
  const copy = project.publish;
  const text = project.shots.map(s => s.narration).join("").trim();

  async function generate() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const next = await api<PublishCopy>("/api/publish-copy", { json: { text, title: project.meta.title, hook: project.meta.hook, platform: project.config.platform, genre: project.config.genre }, timeout: 150_000 });
      update({ publish: normalizePublishCopy(next) });
    } catch (e) { setError(message(e, "生成发布文案失败。")); }
    finally { setBusy(false); }
  }
  async function write(label: string, value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(label); setTimeout(() => setCopied(""), 1500); }
    catch { setError("复制失败，请手动选中文字复制。"); }
  }

  return <section className="surface publish-copy" aria-label="发布文案">
    <h2>发布文案</h2>
    {copy && <>
      <ul className="bullet-list">{copy.titles.map((title, i) => <li key={i}>{title} <button className="link-button" onClick={() => write(`t${i}`, title)}>{copied === `t${i}` ? "已复制" : "复制"}</button></li>)}</ul>
      <label className="field"><span>简介</span><textarea className="input" rows={3} maxLength={200} value={copy.description} disabled={locked} onChange={e => update({ publish: { ...copy, description: e.target.value } })} /></label>
      <p className="field-note">{copy.hashtags.map(t => `#${t}`).join(" ")}</p>
      <button className="button secondary block" onClick={() => write("all", publishText(copy))}>{copied === "all" ? "已复制" : "复制 标题 + 简介 + 标签"}</button>
    </>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <button className="button ghost block" disabled={busy || locked || !text} onClick={generate}>{busy ? "正在生成…" : copy ? "重新生成" : "生成发布文案"}</button>
    <p className="field-note">按{project.config.platform || "抖音"}平台风格生成 5 个备选标题、简介和话题标签，会调用文本模型。</p>
  </section>;
}
