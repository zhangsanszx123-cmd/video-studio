"use client";
import { useEffect, useState } from "react";
import { api, message } from "@/lib/client";
import { useProject } from "./project-provider";

const messages = {
  opening: "正在打开抖音创作者中心…",
  waiting: "如果抖音要求登录，请在打开的窗口扫码。助手会继续打开视频上传页。",
  uploading: "已开始准备成片和文案，请保持抖音窗口打开。",
  covers: "正在等待视频就绪并设置项目封面，请保持抖音窗口打开。",
  review: "请在抖音窗口检查上传进度、文案、话题和封面，再点击发布。",
  cover_manual: "抖音未确认封面已保存，请检查编辑页的封面预览。",
  manual: "请在抖音窗口继续操作。若素材或文案未填好，可下载成片并复制文案手动填写。",
  published: "抖音提示发布成功。",
  closed: "抖音窗口已关闭。若刚才已点击发布，请先到抖音核对作品状态。",
  failed: "无法打开 Chrome。请确认已安装 Google Chrome，并关闭遗留的抖音助手窗口后重试。",
};
type Task = { jobId: string; status: keyof typeof messages; active: boolean };
type Result = { task: Task | null };
const endpoint = "/api/local/douyin";

export default function DouyinPublishAction() {
  const { project, save, locked } = useProject();
  const [available, setAvailable] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = project.id;
  const active = task?.active ?? false;
  const jobId = project.finalVideoId;

  useEffect(() => {
    if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch(`${endpoint}?projectId=${id}`, { cache: "no-store", signal: controller.signal });
        if (response.status === 404 || response.status === 401) {
          if (!controller.signal.aborted) setAvailable(false);
          return;
        }
        if (response.ok) {
          const result: Result = await response.json();
          if (controller.signal.aborted) return;
          setAvailable(true);
          setTask(result.task);
        }
      } catch { /* Retry transient local connection errors. */ }
      if (active && !controller.signal.aborted) timer = setTimeout(poll, 1_500);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [id, active]);

  async function send() {
    const target = active ? task?.jobId : jobId;
    if (busy || !target) return;
    setBusy(true);
    setError("");
    try {
      if (!active) await save();
      const result = await api<Result>(endpoint, { json: { projectId: id, jobId: target }, timeout: 10_000 });
      setTask(result.task);
    } catch (e) { setError(message(e, "无法启动抖音助手。")); }
    finally { setBusy(false); }
  }

  if (!available || ((project.config.platform || "抖音") !== "抖音" && !active)) return null;
  const published = task?.status === "published" && task.jobId === jobId;
  return <>
    <button type="button" className="button primary large publish-footer-send" disabled={busy || locked || (!active && (!jobId || published))} onClick={send}>
      {busy ? "正在打开…" : active ? "切到抖音窗口" : "发送到抖音"}
    </button>
    <div className="publish-footer-feedback">
      <span className="muted" role="status">{task && (active || task.jobId === jobId) ? messages[task.status] : jobId ? "上传当前导出的成片，发布由你在抖音确认。" : "请先合成导出成片。"}</span>
      {error && <span className="field-error" role="alert">{error}</span>}
    </div>
  </>;
}
