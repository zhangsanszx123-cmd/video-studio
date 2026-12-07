import Link from "next/link";
import HotNavLink from "./hot-nav-link";
import "./landing-page.css";

export default function SiteHeader({ signedIn = false, active }: { signedIn?: boolean; active?: "square" }) {
  const square = <Link href="/public/projects" aria-current={active === "square" ? "page" : undefined}>创作广场</Link>;
  const brand = <Link className="brand" href="/" aria-label="映刻首页"><span className="brand-mark" aria-hidden="true">映</span><span className="brand-name">映刻</span>{!signedIn && <span className="lp-brand-caption">文案成片工作台</span>}</Link>;
  if (signedIn) return <header className="app-header site-header">
    {brand}<span className="header-divider" aria-hidden="true" /><span className="header-project">文案成片工作台</span>
    <nav aria-label="发现选题"><HotNavLink /></nav>
    <nav className="account-nav" aria-label="账号">{square}<Link href="/account">个人中心</Link></nav>
  </header>;
  return <header className="lp-header site-header">
    {brand}<nav className="lp-discover" aria-label="发现选题">{square}<HotNavLink /></nav>
    <div className="lp-account"><Link href="/login">登录</Link><Link className="button primary" href="/login">开始创作<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></Link></div>
  </header>;
}
