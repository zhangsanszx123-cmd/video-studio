import Link from "next/link";
import type { ReactNode } from "react";

export default function AccountShell({ children, variant }: {
  children: ReactNode;
  variant: "auth" | "profile" | "admin";
}) {
  return <div className="app-shell">
    <header className="app-header">
      <Link className="brand" href="/"><span className="brand-mark" aria-hidden>映</span><span className="brand-name">映刻</span></Link>
      {variant !== "auth" && <nav className="account-nav" aria-label="账号与工作台">
        <Link href="/">工作台</Link>
      </nav>}
    </header>
    <main className={`account-main account-${variant}`}>{children}</main>
  </div>;
}
