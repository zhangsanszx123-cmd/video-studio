import { notFound } from "next/navigation";
import { localMode } from "@/lib/local-settings";
import SiteHeader from "@/components/site-header";
import LocalApiSettings from "@/components/local-api-settings";
import "../../guide.css";
export const metadata = { title: "本地 API 配置 · 映刻" };
export const dynamic = "force-dynamic";
export default function LocalSettingsPage() {
  if (!localMode()) notFound();
  return <><SiteHeader /><main className="guide-shell guide-narrow"><header className="guide-heading"><p>本地部署</p><h1>配置你自己的 API</h1><p>首次使用先配置服务，之后可以随时回来修改。</p></header><LocalApiSettings /></main></>;
}
