import "./hide-child-windows.mjs";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, makeCancelSignal, openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { availableParallelism } from "node:os";
import path from "node:path";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { jobPath, readJob, renderDirectory, replaceRenderFile, writeJob } from "../src/lib/video-jobs";
import { renderChromiumOptions, renderPort } from "../src/lib/render-network";

const job = readJob(process.argv[2]);
process.env.YINGKE_RENDER_PROCESS_AUDIT = jobPath(job.id, "processes.jsonl");
let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
let watchdog: ReturnType<typeof setInterval> | undefined;
let stalled = false;
function update(progress: number, stage: string) { job.progress = progress; job.stage = stage; writeJob(job); }
try {
  job.workerPid = process.pid;
  job.status = "rendering"; update(2, "正在准备成片素材");
  const { video, cover } = JSON.parse(readFileSync(jobPath(job.id, "props.json"), "utf8"));
  const serveUrl = await bundle({ entryPoint: path.resolve("src/remotion/index.tsx"), publicDir: renderDirectory(job.id) });
  update(8, "正在准备渲染浏览器");
  const installed = await ensureBrowser({ logLevel: "error", chromeMode: "headless-shell" });
  if (!("path" in installed)) throw new Error("没有可用的渲染浏览器。");
  browser = await openBrowser("chrome", { browserExecutable: installed.path, chromeMode: "headless-shell", chromiumOptions: renderChromiumOptions, logLevel: "error" });
  const port = await renderPort();
  update(10, "正在生成封面");
  const coverComposition = await selectComposition({ serveUrl, port, id: "Cover", inputProps: cover, puppeteerInstance: browser });
  await renderStill({ composition: coverComposition, serveUrl, port, inputProps: cover, output: jobPath(job.id, "png"), imageFormat: "png", puppeteerInstance: browser });
  const composition = await selectComposition({ serveUrl, port, id: "FinalVideo", inputProps: video, puppeteerInstance: browser });
  let lastWrite = 0;
  let lastActivity = Date.now(), lastProgress = "";
  const { cancel, cancelSignal } = makeCancelSignal();
  watchdog = setInterval(() => {
    if (Date.now() - lastActivity < 3 * 60_000) return;
    stalled = true;
    clearInterval(watchdog);
    cancel();
  }, 10_000);
  await renderMedia({
    composition, serveUrl, port, codec: "h264", audioCodec: "aac", outputLocation: jobPath(job.id, "partial.mp4"), inputProps: video,
    puppeteerInstance: browser, concurrency: Math.max(1, Math.min(8, Number(process.env.REMOTION_CONCURRENCY) || (process.platform === "win32" ? 2 : Math.max(2, Math.floor(availableParallelism() / 2))))), crf: 23, pixelFormat: "yuv420p", cancelSignal,
    onProgress: ({ progress, stitchStage, renderedFrames, encodedFrames }) => {
      const checkpoint = `${renderedFrames}/${encodedFrames}/${stitchStage}/${progress}`;
      if (checkpoint !== lastProgress) { lastActivity = Date.now(); lastProgress = checkpoint; }
      if (Date.now() - lastWrite > 2000) {
        // A missed progress update should not stop the actual video render.
        try { update(12 + Math.round(progress * 86), stitchStage === "muxing" ? "正在封装音视频" : `正在渲染成片画面 ${renderedFrames}/${composition.durationInFrames} 帧`); }
        catch { /* The next callback tries to persist progress again. */ }
        lastWrite = Date.now();
      }
    },
  });
  replaceRenderFile(jobPath(job.id, "partial.mp4"), jobPath(job.id, "mp4"));
  job.seconds = composition.durationInFrames / composition.fps; job.hasCover = true;
  job.status = "completed"; update(100, "成片已生成");
} catch (error) {
  let diagnostic = error instanceof Error ? error.stack || error.message : String(error);
  for (const secret of [process.env.TOAPIS_API_KEY, process.env.VOLCENGINE_TTS_API_KEY]) if (secret) diagnostic = diagnostic.replaceAll(secret, "[REDACTED]");
  writeFileSync(jobPath(job.id, "log"), diagnostic.slice(0, 6000));
  job.status = "failed"; job.stage = stalled ? "渲染连续 3 分钟没有进展，已停止。可以用现有素材重新生成。" : "成片渲染失败，请检查本地渲染环境后重试（详情见任务日志）。"; writeJob(job); process.exitCode = 1;
} finally {
  clearInterval(watchdog);
  await browser?.close({ silent: true }).catch(() => {});
  // The publicDir only holds copies of project assets; the originals stay in .local/assets, speech and bgm.
  rmSync(renderDirectory(job.id), { recursive: true, force: true });
}
