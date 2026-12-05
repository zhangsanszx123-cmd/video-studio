"use client";

import Link from "next/link";
import { useState } from "react";
import HotNavLink from "./hot-nav-link";
import "./landing-page.css";

const scenes = [
  { title: "为什么我们总想去远方？", caption: "有时候，出发就是答案。", label: "开场钩子", time: "00:00 — 00:05", theme: "journey" },
  { title: "把日常，过成喜欢的样子", caption: "慢下来，才看得见生活。", label: "情绪展开", time: "00:05 — 00:10", theme: "everyday" },
  { title: "下一站，遇见新的自己", caption: "你的故事，现在开始。", label: "收尾金句", time: "00:10 — 00:15", theme: "future" },
];

function Icon({ name }: { name: "play" | "script" | "image" | "audio" | "export" | "check" | "arrow" }) {
  const paths = {
    play: "m9 5 11 7-11 7V5Z",
    script: "M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7M9 16h5",
    image: "M3 4h18v16H3V4Zm0 12 6-6 5 5 3-3 4 4M16 8h.01",
    audio: "M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4",
    export: "M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6",
    check: "m5 12 4 4L19 6",
    arrow: "M4 12h16m-6-6 6 6-6 6",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function SceneArt({ theme = "journey", small = false }: { theme?: string; small?: boolean }) {
  return <svg className={`lp-scene-art scene-${theme}`} viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label={theme === "everyday" ? "暖色窗景与远山插画" : "落日、山峦与蜿蜒公路插画"}>
    <rect width="800" height="500" className="art-sky" />
    <circle cx={theme === "future" ? 570 : 620} cy="130" r="65" className="art-sun" />
    <path d="M0 260 120 150 230 245 370 125 530 280 650 190 800 260V500H0Z" className="art-back" />
    <path d="m0 330 180-120 170 150 180-105 270 100V500H0Z" className="art-mid" />
    <path d="M0 380 160 325 310 390 500 325 800 420V500H0Z" className="art-front" />
    <path d="M400 325c-95 45 145 55 45 100-40 18-70 50-35 75h145c-65-58-25-68-20-92 11-50-125-42-135-83Z" className="art-road" />
    <path d="M401 327c-57 38 131 60 81 102-30 25-35 47-10 71" fill="none" stroke="#f8dfad" strokeWidth="3" strokeDasharray="13 17" opacity=".65" />
    {!small && <><path d="m70 393 12-48 12 48m-12-34v61m620-56 15-66 15 66m-15-46v91" stroke="#182b2d" strokeWidth="8" fill="none" /><path d="M170 105h65m-35-18h77M498 65h54" stroke="#fff4d9" strokeWidth="5" strokeLinecap="round" opacity=".35" /></>}
    {theme === "everyday" && <path d="M0 0h800v500H0V0Zm90 55v390h620V55H90Zm310 0v390M90 270h620" fillRule="evenodd" fill="#482e38" stroke="#482e38" strokeWidth="18" />}
  </svg>;
}

export default function LandingPage() {
  const [active, setActive] = useState(0);
  const scene = scenes[active];
  return <div className="lp">
    <header className="lp-header">
      <Link className="brand" href="/" aria-label="映刻首页"><span className="brand-mark" aria-hidden="true">映</span><span className="brand-name">映刻</span><span className="lp-brand-caption">文案成片工作台</span></Link>
      <nav aria-label="发现选题"><HotNavLink /></nav>
      <div className="lp-account"><Link href="/login">登录</Link><Link className="button primary" href="/register">开始创作<Icon name="arrow" /></Link></div>
    </header>
    <main>
      <section className="lp-hero lp-container">
        <div className="lp-hero-copy"><div className="lp-intro"><span />从一句灵感，到一条完整视频</div>
          <h1>让你的文案，<br />有画面，有声音。</h1>
          <p>写下想讲的故事，把分镜、画面、配音和字幕串在一起。少一点来回切换，多一点专注创作。</p>
          <div className="lp-hero-actions"><Link href="/register" className="button primary large">创建我的第一条视频<Icon name="arrow" /></Link><a href="#studio-preview" className="lp-demo-link"><Icon name="play" />看看创作过程</a></div>
          <div className="lp-hero-notes"><span><Icon name="check" />邮箱即可注册</span><span><Icon name="check" />项目自动保存</span><span><Icon name="check" />支持横竖屏</span></div>
        </div>
        <div className="lp-preview-wrap" id="studio-preview">
          <div className="lp-preview-heading"><span className="lp-live-dot" />你的下一条作品，可以从这里开始<span>界面示意</span></div>
          <div className="lp-editor">
            <div className="lp-editor-bar"><div className="lp-window-dots"><i /><i /><i /></div><span>一次说走就走的旅行</span><span className="lp-saved"><Icon name="check" />已保存</span></div>
            <div className="lp-editor-tabs"><span>文案与设定</span><span className="selected">分镜创作</span><span>成片导出</span></div>
            <div className="lp-editor-stage"><SceneArt theme={scene.theme} /><span className="lp-preview-tag">{scene.label}</span><div className="lp-stage-copy"><span>把想法变成画面</span><strong>{scene.title}</strong></div><div className="lp-caption">{scene.caption}</div><span className="lp-stage-time">{scene.time}</span></div>
            <div className="lp-timeline"><div className="lp-timeline-label"><Icon name="image" /><span>分镜画面</span><small>点击切换示例</small></div><div className="lp-scene-list">{scenes.map((item, index) => <button key={item.theme} type="button" className={index === active ? "active" : ""} onClick={() => setActive(index)} aria-pressed={index === active} aria-label={`查看分镜 ${index + 1}：${item.label}`}><span className="lp-scene-thumb"><SceneArt theme={item.theme} small /><span>{String(index + 1).padStart(2, "0")}</span></span><span>{item.label}<small>5 秒</small></span></button>)}</div><div className="lp-audio-track"><Icon name="audio" /><span className="lp-waveform" aria-hidden="true">{Array.from({ length: 64 }, (_, i) => <i key={i} style={{ height: `${7 + (i * 17 % 23)}px` }} />)}</span><span>配音与字幕</span></div></div>
          </div>
          <div className="lp-preview-foot"><span><Icon name="script" />一段文案</span><i /><span><Icon name="image" />一组分镜</span><i /><span><Icon name="export" />一条作品</span></div>
        </div>
      </section>

    </main>
  </div>;
}
