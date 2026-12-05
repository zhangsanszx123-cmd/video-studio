"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DouyinTrends } from "@/lib/douyin-trends";
import "./douyin-hot-board.css";

function HeatIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M13 3c1 6-4 5-4 9-2-1-2-3-2-3-5 6-2 12 5 12 8 0 10-9 1-18Z" /><path d="M12 14c-4 4-2 7 0 7s5-3 0-7Z" /></svg>;
}

function formatHeat(heat: number) {
  return heat > 0 ? `${(heat / 10_000).toLocaleString("zh-CN", { maximumFractionDigits: 1 })}万` : "—";
}

export default function DouyinHotBoard({ signedIn }: { signedIn: boolean }) {
  const [data, setData] = useState<DouyinTrends | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const response = await fetch("/api/trends/douyin", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "热榜加载失败，请稍后重试。");
      setData(body);
    } catch (error) {
      setError(error instanceof Error ? error.message : "网络连接失败，请稍后重试。");
    } finally { setLoading(false); busy.current = false; }
  }, []);
  function refresh() {
    if (busy.current) return;
    setLoading(true);
    setError("");
    void load();
  }
  useEffect(() => {
    const initialLoad = setTimeout(() => { void load(); }, 0);
    return () => {
      clearTimeout(initialLoad);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, [load]);
  async function copy(title: string) {
    try { await navigator.clipboard.writeText(title); setNotice("选题已复制，可以粘贴到你的创作文案中。"); }
    catch { setNotice("复制失败，请选中话题文字手动复制。"); }
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 3000);
  }
  const filtered = data?.topics.filter(item => item.title.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const updated = data ? new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(data.fetchedAt) : "";
  return <div className="hot-page">
    <header className="app-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">映</span><span className="brand-name">映刻</span></Link><span className="header-divider" /><Link className="hot-header-label" href="/trends" aria-current="page"><HeatIcon />抖音热榜</Link><nav className="account-nav" aria-label="账号与工作台"><Link href="/">{signedIn ? "创作工作台" : "首页"}</Link><Link href={signedIn ? "/account" : "/login"}>{signedIn ? "个人中心" : "登录"}</Link>{!signedIn && <Link href="/register" className="button primary">开始创作</Link>}</nav></header>
    <main className="hot-main">
      <section className="hot-heading"><div><p className="hot-eyebrow"><span />发现正在发生的故事</p><h1>抖音热榜<span>找到下一条视频的灵感。</span></h1><p>看看大家正在关注什么，把热点变成自己的创作切入点。</p></div><div className="hot-update"><span>{data ? `${updated} 获取` : "正在获取榜单"}</span><button className="button secondary" onClick={refresh} disabled={loading}><span className={loading ? "hot-refresh spinning" : "hot-refresh"} aria-hidden="true">↻</span>{loading ? "加载中…" : "刷新榜单"}</button><small>每 5 分钟更新一次 · 访问时获取</small></div></section>
      {error && <div className="banner is-error" role="alert">{error}<button className="link-button" disabled={loading} onClick={refresh}>重新加载</button></div>}
      {data?.stale && <p className="hot-stale" role="status">暂时无法更新，当前展示最近一次成功获取的榜单。</p>}
      {!data && loading && <div className="hot-loading" role="status"><span className="spinner" /><h2>正在获取抖音热榜</h2><p>准备一些新的选题灵感…</p></div>}
      {!data && !loading && <div className="hot-loading"><HeatIcon /><h2>热榜暂时没有加载成功</h2><p>稍后重试，即可查看最新话题。</p></div>}
      {data && <>
        <section className="hot-leaders" aria-label="热榜前三名">{data.topics.slice(0, 3).map(item => <a key={item.id} href={item.url} target="_blank" rel="noopener noreferrer" className={`hot-leader leader-${item.rank}`}><div className="hot-leader-top"><span><HeatIcon />热榜第 {item.rank} 名</span><span aria-hidden="true">↗</span></div><h2>{item.title}</h2><div className="hot-leader-bottom"><span>{formatHeat(item.heat)}<small>热度</small></span><span className="hot-leader-rank" aria-hidden="true">{String(item.rank).padStart(2, "0")}</span></div></a>)}</section>
        <div className="hot-content"><section className="hot-board" aria-labelledby="hot-list-title"><div className="hot-board-heading"><div><h2 id="hot-list-title">热点榜单<span>{data.topics.length}</span></h2><p>按抖音热榜顺序排列</p></div><label className="hot-search"><span aria-hidden="true">⌕</span><input type="search" placeholder="搜索热榜话题" aria-label="搜索热榜话题" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
          <div className="hot-list-head"><span>排名</span><span>热搜话题</span><span>热度</span><span>选题</span></div><ol className="hot-list">{filtered.map(item => <li key={item.id}><span className={`hot-rank rank-${item.rank}`}>{String(item.rank).padStart(2, "0")}</span><a href={item.url} target="_blank" rel="noopener noreferrer" className="hot-topic-title">{item.title}<span aria-hidden="true">↗</span></a><span className="hot-value">{item.rank <= 3 && <HeatIcon />}{formatHeat(item.heat)}</span><button className="hot-copy" onClick={() => void copy(item.title)} aria-label={`复制选题：${item.title}`}>复制</button></li>)}</ol>{!filtered.length && <div className="hot-empty"><h3>没有找到这个话题</h3><p>换个关键词，或清空搜索查看全部榜单。</p><button className="button ghost" onClick={() => setQuery("")}>清空搜索</button></div>}
          <div className="hot-board-foot"><span>数据来源：抖音 · TikHub</span><span>点击话题前往抖音查看</span></div>
        </section><aside className="hot-sidebar"><section className="hot-rising"><div className="hot-side-title"><span className="hot-rising-icon" aria-hidden="true">↗</span><div><h2>上升热点</h2><p>关注正在升温的话题</p></div></div>{data.rising.length ? <ol>{data.rising.map((item, index) => <li key={item.id}><span>{index + 1}</span><a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<small>去抖音看看 ↗</small></a></li>)}</ol> : <p className="hot-empty-rising">当前暂无上升热点。</p>}</section><section className="hot-creative"><span className="hot-creative-symbol" aria-hidden="true">映</span><h2>看见热点，<br />讲出你的观点。</h2><p>找到感兴趣的话题，复制选题，回到工作台开始写下你的故事。</p><Link className="button primary" href={signedIn ? "/" : "/register"}>{signedIn ? "前往创作工作台" : "创建我的创作账号"}<span aria-hidden="true">↗</span></Link></section><p className="hot-source-note">热度用于观察话题关注度。创作前，请核实信息并形成自己的表达。</p></aside></div>
      </>}
    </main>{notice && <div className="hot-toast" role="status">{notice}</div>}
  </div>;
}
