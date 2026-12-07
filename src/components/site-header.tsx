import Link from "next/link";
import HotNavLink from "./hot-nav-link";
import LocalSettingsLink from "./local-settings-link";
import "./landing-page.css";

export default function SiteHeader({ signedIn = false, active }: { signedIn?: boolean; active?: "square" | "help" | "downloads" | "projects" }) {
  const square = <Link href="/public/projects" aria-current={active === "square" ? "page" : undefined}>创作广场</Link>;
  const brand = <Link className="brand" href="/" aria-label="映刻首页"><span className="brand-mark" aria-hidden="true">映</span><span className="brand-name">映刻</span><span className="lp-brand-caption">文案成片工作台</span></Link>;
  return <header className="lp-header site-header">
    {brand}<nav className="lp-discover" aria-label="网站导航">{square}<Link href="/help" aria-current={active === "help" ? "page" : undefined}>使用文档</Link><Link href="/downloads" aria-current={active === "downloads" ? "page" : undefined}>下载</Link><LocalSettingsLink /><HotNavLink /></nav>
    <nav className="lp-account" aria-label="账号">{signedIn
      ? <><Link href="/projects" aria-current={active === "projects" ? "page" : undefined}>我的项目</Link><Link href="/account">个人中心</Link></>
      : <><Link href="/login">登录</Link><Link className="button primary" href="/login">开始创作<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></Link></>}
    </nav>
  </header>;
}
