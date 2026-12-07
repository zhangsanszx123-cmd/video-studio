import Link from "next/link";
import SiteHeader from "@/components/site-header";
import { currentAccount } from "@/lib/session";
import { localRelease } from "@/lib/local-release";
import { localMode } from "@/lib/local-settings";
import "../guide.css";
export const metadata = { title: "下载本地版 · 映刻" };
export const dynamic = "force-dynamic";
const BAIDU_PAN_URL = "https://pan.baidu.com/s/1qbrRgrGJJKVPsy-QX0FV8w?pwd=2qku";
const BAIDU_PAN_CODE = "2qku";

export default async function DownloadsPage() {
  const [user, release] = await Promise.all([currentAccount(), localRelease()]);
  return <><SiteHeader signedIn={!!user} active="downloads" /><main className="guide-shell guide-narrow"><header className="guide-heading"><p>映刻本地版</p><h1>在你的电脑上创作与出片</h1><p>保留熟悉的浏览器界面，使用本机 CPU 渲染，项目和素材保存在本机。</p></header>
    <section className="guide-panel"><h2>Windows 64 位安装包</h2><p>适用于 Windows 10 / 11 x64。内置 Node.js、视频渲染浏览器、FFmpeg 与字体，无需额外安装开发环境。</p><div className="guide-actions"><a className="button primary" href={BAIDU_PAN_URL} target="_blank" rel="noopener noreferrer">百度网盘下载 Windows 安装包{release ? ` · v${release.version}` : ""}</a><Link className="button secondary" href="/help#local">安装与使用说明</Link></div><p className="field-note">提取码：<code>{BAIDU_PAN_CODE}</code>{release ? ` · 大小约 ${(release.bytes / 1024 / 1024).toFixed(0)} MB` : ""}。当前安装包未做代码签名。</p>{release && <details><summary>SHA-256 校验值</summary><code className="guide-hash">{release.sha256}</code></details>}</section>
    <section className="guide-panel"><h2>安装后怎么用</h2><ol><li>运行安装程序，在当前 Windows 用户下安装。</li><li>双击桌面“映刻”，浏览器会打开本地页面。</li><li>填写自己的 API Key，再注册本机账号、开始创作。</li><li>结束时使用开始菜单中的“退出映刻”。关闭浏览器不会停止后台服务。</li></ol><p>AI 拆分镜、生图、配音仍需联网和服务商额度。视频渲染在本机完成，速度取决于电脑配置。</p>{localMode() && <Link className="link-button" href="/local/settings">打开本机 API 配置 →</Link>}</section>
  </main></>;
}
