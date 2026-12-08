import "./hide-child-windows.mjs";
import { bundle } from "@remotion/bundler";
import { renderChromiumOptions, renderPort } from "../src/lib/render-network";
import { ensureBrowser, openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { jobPath, readJob, renderDirectory, writeJob } from "../src/lib/video-jobs";

const job = readJob(process.argv[2]);
let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
function update(progress: number, stage: string) { job.progress = progress; job.stage = stage; writeJob(job); }
try {
  job.workerPid = process.pid;
  job.status = "rendering"; update(5, "正在准备封面素材");
  const { covers } = JSON.parse(readFileSync(jobPath(job.id, "props.json"), "utf8")) as { covers: Record<string, Record<string, unknown>> };
  const serveUrl = await bundle({ entryPoint: path.resolve("src/remotion/index.tsx"), publicDir: renderDirectory(job.id) });
  update(40, "正在准备渲染浏览器");
  const installed = await ensureBrowser({ logLevel: "error", chromeMode: "headless-shell" });
  if (!("path" in installed)) throw new Error("没有可用的渲染浏览器。");
  browser = await openBrowser("chrome", { browserExecutable: installed.path, chromeMode: "headless-shell", chromiumOptions: renderChromiumOptions, logLevel: "error" });
  const port = await renderPort();
  const entries = Object.entries(covers);
  for (const [i, [name, inputProps]] of entries.entries()) {
    update(50 + Math.round(i / entries.length * 45), "正在生成封面");
    const composition = await selectComposition({ serveUrl, port, id: "Cover", inputProps, puppeteerInstance: browser });
    await renderStill({ composition, serveUrl, port, inputProps, output: jobPath(job.id, `${name}.png`), imageFormat: "png", puppeteerInstance: browser });
  }
  job.hasCover = true; job.status = "completed"; update(100, "封面已生成");
} catch (error) {
  let diagnostic = error instanceof Error ? error.stack || error.message : String(error);
  for (const secret of [process.env.TOAPIS_API_KEY, process.env.VOLCENGINE_TTS_API_KEY]) if (secret) diagnostic = diagnostic.replaceAll(secret, "[REDACTED]");
  writeFileSync(jobPath(job.id, "log"), diagnostic.slice(0, 6000));
  job.status = "failed"; job.stage = "封面生成失败，请检查本地渲染环境后重试（详情见任务日志）。"; writeJob(job); process.exitCode = 1;
} finally {
  await browser?.close({ silent: true }).catch(() => {});
  rmSync(renderDirectory(job.id), { recursive: true, force: true });
}
