"use client";

import { useRef, useState, type ReactNode } from "react";
import LandingPage, { type LandingPreview } from "./landing-page";
import { isProjectId } from "@/lib/projects";

export default function SignedInLanding({ showcase, preview }: { showcase?: ReactNode; preview?: LandingPreview }) {
  const createPending = useRef(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  async function create(automatic = false) {
    if (createPending.current) return;
    createPending.current = true;
    setCreating(true);
    setCreateError("");
    try {
      const r = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(automatic ? { generationMode: "automatic" } : { name: "新项目" }), signal: AbortSignal.timeout(30_000) });
      const p = await r.json();
      if (!r.ok) throw new Error(p.error || "创建项目失败。");
      if (typeof p.id !== "string" || !isProjectId(p.id)) throw new Error("项目返回格式不正确，请刷新后确认创建结果。");
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- intentionally reload after creation to recover from stalled client router
      window.location.assign(`/projects/${p.id}/${automatic ? "auto" : "setup"}`);
    } catch (e) {
      setCreateError(e instanceof Error && e.name === "TimeoutError" ? "创建请求等待超时，项目可能已保存。请前往“我的项目”确认，避免重复创建。" : e instanceof Error ? e.message : "创建项目失败。");
    } finally {
      createPending.current = false;
      setCreating(false);
    }
  }

  return <LandingPage
    signedIn
    preview={preview}
    showcase={showcase}
    createAction={<>
      <button className="button primary large" disabled={creating} onClick={() => create()}>{creating ? "正在创建…" : "开始创作"}<span aria-hidden="true">→</span></button>
      <button className="button secondary large" disabled={creating} onClick={() => create(true)}>全自动生成</button>
    </>}
    feedback={createError ? <div className="banner is-error lp-create-error" role="alert">{createError}</div> : undefined}
  />;
}
