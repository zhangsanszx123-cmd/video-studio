"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
export default function LocalSettingsLink() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) return;
    fetch("/api/local/control", { cache: "no-store" }).then(response => { if (response.ok) setAvailable(true); }).catch(() => {});
  }, []);
  return available ? <Link href="/local/settings">API 配置</Link> : null;
}
