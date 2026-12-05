import Link from "next/link";

export default function HotNavLink() {
  return <Link href="/trends" className="hot-nav-entry">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 3c1 6-4 5-4 9-2-1-2-3-2-3-5 6-2 12 5 12 8 0 10-9 1-18Z" /><path d="M12 14c-4 4-2 7 0 7s5-3 0-7Z" /></svg>
    抖音热榜
  </Link>;
}
