"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
const services = [
  { key: "GRSAI_API_KEY", label: "Grsai API Key", text: "用于 Grsai 文本模型和 GPT Image 生图。", href: "https://grsai.ai/zh/dashboard/api-keys", site: "前往 Grsai 获取" },
  { key: "TOAPIS_API_KEY", label: "ToAPIs API Key", text: "用于 AI 拆分镜和生成画面。", href: "https://toapis.com/", site: "前往 ToAPIs 获取" },
  { key: "VOLCENGINE_TTS_API_KEY", label: "火山引擎配音 API Key", text: "用于生成旁白配音，需要开通对应语音服务。", href: "https://console.volcengine.com/speech/app", site: "前往火山引擎控制台获取" },
] as const;
type Summary = { configured: Record<string, boolean>; baseUrl: string; grsaiBaseUrl: string; voiceId: string };
export default function LocalApiSettings() {
  const [summary, setSummary] = useState<Summary>();
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [clearKeys, setClearKeys] = useState<string[]>([]);
  const [baseUrl, setBaseUrl] = useState("https://toapis.cn/v1");
  const [grsaiBaseUrl, setGrsaiBaseUrl] = useState("https://grsai.dakka.com.cn");
  const [voiceId, setVoiceId] = useState("multi_female_mizai_v3_uranus_bigtts");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetch("/api/local/settings", { cache: "no-store" }).then(async response => {
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setSummary(data); setBaseUrl(data.baseUrl); setGrsaiBaseUrl(data.grsaiBaseUrl); setVoiceId(data.voiceId);
    }).catch(() => setNotice("请通过桌面上的“映刻”快捷方式打开配置页面。"));
  }, []);
  async function save(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setNotice("");
    try {
      const response = await fetch("/api/local/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...keys, clearKeys, GRSAI_BASE_URL: grsaiBaseUrl, TOAPIS_BASE_URL: baseUrl, VOLCENGINE_TTS_VOICE_ID: voiceId }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setSummary(data); setKeys({}); setClearKeys([]); setNotice("配置已保存到本机并生效。保存不会调用付费接口。");
    } catch (error) { setNotice(error instanceof Error ? error.message : "保存失败，请重试。"); }
    finally { setSaving(false); }
  }
  return <form className="local-settings-form" onSubmit={save} autoComplete="off">
    <p className="field-note">填写你自己的服务商密钥。密钥仅保存在当前 Windows 用户的数据目录，已保存的密钥不会显示在页面上。留空保留原值。</p>
    {services.map(service => <div className="local-key-field" key={service.key}>
      <label className="field"><span>{service.label}<small>{summary?.configured[service.key] ? "已配置" : "未配置"}</small></span><input className="input" type="password" autoComplete="new-password" maxLength={2048} value={keys[service.key] || ""} disabled={!summary || saving || clearKeys.includes(service.key)} placeholder={summary?.configured[service.key] ? "已保存，留空保留" : "填写你自己的 API Key"} onChange={event => setKeys({ ...keys, [service.key]: event.target.value })} /><span className="field-note">{service.text} <a href={service.href} target="_blank" rel="noopener noreferrer">{service.site} ↗</a></span></label>
      {summary?.configured[service.key] && <label className="local-clear"><input type="checkbox" disabled={saving} checked={clearKeys.includes(service.key)} onChange={event => setClearKeys(previous => event.target.checked ? [...previous, service.key] : previous.filter(key => key !== service.key))} />清除此密钥</label>}
    </div>)}
    <details><summary>服务地址与配音音色</summary><label className="field"><span>ToAPIs API 地址</span><input className="input" type="url" maxLength={2048} value={baseUrl} disabled={!summary || saving} onChange={event => setBaseUrl(event.target.value)} /></label><label className="field"><span>配音音色 ID</span><input className="input" maxLength={2048} value={voiceId} disabled={!summary || saving} onChange={event => setVoiceId(event.target.value)} /></label></details>
    {notice && <p className="banner" role="status">{notice}</p>}
    <label className="field"><span>Grsai 服务节点</span><select className="input" value={grsaiBaseUrl} disabled={!summary || saving} onChange={event => setGrsaiBaseUrl(event.target.value)}><option value="https://grsai.dakka.com.cn">国内节点</option><option value="https://grsaiapi.com">全球节点</option></select></label>
    <div className="guide-actions"><button className="button primary" disabled={!summary || saving}>{saving ? "保存中…" : "保存本地配置"}</button><Link className="button secondary" href="/">进入工作台</Link></div>
    <p className="field-note">生图、拆分镜与配音仍需联网，费用由对应服务商收取。本机视频渲染使用你的电脑资源。</p>
  </form>;
}
