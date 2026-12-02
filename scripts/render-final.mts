import "./hide-child-windows.mjs";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { availableParallelism } from "node:os";
import path from "node:path";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { jobPath, readJob, renderDirectory, writeJob } from "../src/lib/video-jobs";

const job = readJob(process.argv[2]);
process.env.YINGKE_RENDER_PROCESS_AUDIT = jobPath(job.id, "processes.jsonl");
let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
function update(progress: number, stage: string) { job.progress = progress; job.stage = stage; writeJob(job); }
try {
  job.status = "rendering"; update(2, "正在准备成片素材");
  const { video, cover } = JSON.parse(readFileSync(jobPath(job.id, "props.json"), "utf8"));
  const serveUrl = await bundle({ entryPoint: path.resolve("src/remotion/index.tsx"), publicDir: renderDirectory(job.id) });
  update(8, "正在准备渲染浏览器");
  const installed = await ensureBrowser({ logLevel: "error", chromeMode: "headless-shell" });
  if (!("path" in installed)) throw new Error("没有可用的渲染浏览器。");
  browser = await openBrowser("chrome", { browserExecutable: installed.path, chromeMode: "headless-shell", chromiumOptions: { headless: true, gl: "swangle" }, logLevel: "error" });
  update(10, "正在生成封面");
  const coverComposition = await selectComposition({ serveUrl, id: "Cover", inputProps: cover, puppeteerInstance: browser });
  await renderStill({ composition: coverComposition, serveUrl, inputProps: cover, output: jobPath(job.id, "png"), imageFormat: "png", puppeteerInstance: browser });
  const composition = await selectComposition({ serveUrl, id: "FinalVideo", inputProps: video, puppeteerInstance: browser });
  let lastWrite = 0;
  await renderMedia({
    composition, serveUrl, codec: "h264", audioCodec: "aac", outputLocation: jobPath(job.id, "partial.mp4"), inputProps: video,
    puppeteerInstance: browser, concurrency: Math.max(2, Math.min(8, Math.floor(availableParallelism() / 2))), crf: 18, pixelFormat: "yuv420p",
    onProgress: ({ progress, stitchStage }) => {
      if (Date.now() - lastWrite > 800) { update(12 + Math.round(progress * 86), stitchStage === "muxing" ? "正在封装音视频" : "正在渲染成片画面"); lastWrite = Date.now(); }
    },
  });
  renameSync(jobPath(job.id, "partial.mp4"), jobPath(job.id, "mp4"));
  job.seconds = composition.durationInFrames / composition.fps; job.hasCover = true;
  job.status = "completed"; update(100, "成片已生成");
} catch (error) {
  let diagnostic = error instanceof Error ? error.stack || error.message : String(error);
  for (const secret of [process.env.TOAPIS_API_KEY, process.env.VOLCENGINE_TTS_API_KEY]) if (secret) diagnostic = diagnostic.replaceAll(secret, "[REDACTED]");
  writeFileSync(jobPath(job.id, "log"), diagnostic.slice(0, 6000));
  job.status = "failed"; job.stage = "成片渲染失败，请检查本地渲染环境后重试（详情见任务日志）。"; writeJob(job); process.exitCode = 1;
} finally {
  await browser?.close({ silent: true }).catch(() => {});
  // The publicDir only holds copies of project assets; the originals stay in .local/assets, speech and bgm.
  rmSync(renderDirectory(job.id), { recursive: true, force: true });
}
