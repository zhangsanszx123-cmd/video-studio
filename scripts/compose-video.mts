import { spawn } from "node:child_process";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { writeFile, rename } from "node:fs/promises";
import { readJob, writeJob, jobPath, jobDirectory } from "../src/lib/video-jobs";

const job = readJob(process.argv[2]);
const execute = promisify(execFile);
async function duration(file: string) {
  const { stdout } = await execute(process.env.FFPROBE_PATH || "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file], { windowsHide: true, timeout: 30_000 });
  const n = Number(stdout.trim());
  if (!Number.isFinite(n) || n <= 0) throw new Error("媒体文件时长无效。");
  return n;
}
try {
  job.status = "rendering"; job.stage = "正在检查分镜视频"; job.progress = 2; writeJob(job);
  const ids = job.sourceJobIds;
  if (!ids?.length) throw new Error("缺少分镜视频。");
  let videoDuration = 0;
  for (const id of ids) {
    if (readJob(id).status !== "completed") throw new Error("有分镜尚未完成。");
    videoDuration += await duration(jobPath(id, "mp4"));
  }
  const outputDuration = job.hasAudio ? await duration(jobPath(job.id, "mp3")) : videoDuration;
  if (outputDuration > 3600) throw new Error("当前版本支持一小时以内的视频。");
  const speedFactor = outputDuration / videoDuration;
  await writeFile(jobPath(job.id, "ffconcat"), "ffconcat version 1.0\n" + ids.map(id => `file '${id}.mp4'`).join("\n"));
  const partial = jobPath(job.id, "partial.mp4");
  const args = ["-hide_banner", "-y", "-f", "concat", "-safe", "1", "-i", jobPath(job.id, "ffconcat")];
  if (job.hasAudio) args.push("-i", jobPath(job.id, "mp3"));
  const filters = `setpts=${speedFactor.toFixed(8)}*(PTS-STARTPTS),fps=30` + (job.hasSubtitles ? `,ass=filename='${job.id}.ass'` : "");
  args.push("-map", "0:v:0", "-vf", filters);
  if (job.hasAudio) args.push("-map", "1:a:0", "-af", "apad", "-c:a", "aac", "-b:a", "192k");
  else args.push("-an");
  args.push("-t", outputDuration.toFixed(6), "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", partial);
  job.stage = job.hasAudio ? "正在拼接画面并加入配音" : "正在按顺序拼接分镜视频"; job.progress = 5; writeJob(job);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || "ffmpeg", args, { cwd: jobDirectory, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let errors = "", lastWrite = 0;
    const timeout = setTimeout(() => { child.kill(); reject(new Error("合成超过20分钟，请缩短视频后重试。")); }, 20 * 60_000);
    child.stderr.on("data", data => { errors = (errors + data.toString()).slice(-5000); });
    child.stdout.on("data", data => {
      const times = [...data.toString().matchAll(/out_time_us=(\d+)/g)];
      if (times.length && Date.now() - lastWrite > 800) {
        job.progress = Math.min(98, 5 + Math.round(Number(times[times.length-1][1]) / 1e6 / outputDuration * 93)); writeJob(job); lastWrite = Date.now();
      }
    });
    child.on("error", error => { clearTimeout(timeout); reject(error); });
    child.on("close", code => { clearTimeout(timeout); if (code === 0) resolve(); else reject(new Error(errors || `FFmpeg退出码${code}`)); });
  });
  await rename(partial, jobPath(job.id, "mp4"));
  job.seconds = outputDuration; job.status = "completed"; job.stage = "完整视频已生成"; job.progress = 100; writeJob(job);
} catch (error) {
  await writeFile(jobPath(job.id, "log"), (error instanceof Error ? error.message : String(error)).slice(0, 6000));
  job.status = "failed"; job.stage = "合成失败，请确认分镜文件、配音及 FFmpeg/ffprobe 可用后重试。"; writeJob(job); process.exitCode = 1;
}
