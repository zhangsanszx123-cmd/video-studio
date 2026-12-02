import "./hide-child-windows.mjs";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition, ensureBrowser, openBrowser } from "@remotion/renderer";
import path from "node:path";
import { writeFileSync } from "node:fs";
import { readJob, writeJob, jobPath } from "../src/lib/video-jobs";
import { readImageAsset } from "../src/lib/assets";

const job = readJob(process.argv[2]);
process.env.YINGKE_RENDER_PROCESS_AUDIT = jobPath(job.id,"processes.jsonl");
let renderBrowser: Awaited<ReturnType<typeof openBrowser>> | undefined;
function update(progress: number, stage: string) { job.progress = progress; job.stage = stage; writeJob(job); }
try {
  job.status = "rendering"; update(2, "正在读取分镜图");
  const image = await readImageAsset(job.imageTaskId);
  const inputProps = { imageSrc: `data:${image.type};base64,${image.data.toString("base64")}`, motion: job.motion, seconds: job.seconds, ratio: job.ratio };
  update(8, "正在准备 Remotion 场景");
  const serveUrl = await bundle({ entryPoint: path.resolve("src/remotion/index.tsx"), publicDir: null });
  update(12, "正在准备渲染浏览器");
  const browser = await ensureBrowser({ logLevel: "error", chromeMode: "headless-shell" });
  if (!("path" in browser)) throw new Error("没有可用的渲染浏览器。");
  renderBrowser = await openBrowser("chrome", { browserExecutable:browser.path,chromeMode:"headless-shell",chromiumOptions:{headless:true,gl:"swangle"},logLevel:"error" });
  const composition = await selectComposition({ serveUrl, id: "ShotVideo", inputProps, puppeteerInstance: renderBrowser });
  let lastWrite = 0;
  await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: jobPath(job.id, "mp4"), inputProps,
    puppeteerInstance: renderBrowser, concurrency: 2, crf: 20, pixelFormat: "yuv420p", muted: true,
    onProgress: ({ progress }) => { if (Date.now() - lastWrite > 800) { update(15 + Math.round(progress * 83), "正在渲染分镜视频"); lastWrite = Date.now(); } },
  });
  job.status = "completed"; update(100, "视频已生成");
} catch (error) {
  let diagnostic = error instanceof Error ? error.stack || error.message : String(error);
  for (const secret of [process.env.TOAPIS_API_KEY, process.env.VOLCENGINE_TTS_API_KEY]) if (secret) diagnostic = diagnostic.replaceAll(secret, "[REDACTED]");
  writeFileSync(jobPath(job.id, "log"), diagnostic.slice(0, 6000));
  job.status = "failed";
  // Keep credentials, remote request details and browser diagnostics out of API responses.
  const message = error instanceof Error ? error.message : "";
  job.stage = /^(分镜图|图片任务|下载分镜图)/.test(message) ? message : "Remotion 渲染失败，请检查本地渲染环境后重试。";
  writeJob(job); process.exitCode = 1;
} finally {
  await renderBrowser?.close({silent:true}).catch(()=>{});
}
