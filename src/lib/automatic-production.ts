import { api, generateSpeech, imageDone, jobActive, queryImageState, sleep, streamStoryboard, type Job } from "./client";
import type { Shot, StoryMeta } from "./contracts";
import { imagePayload, submitImageBatch } from "./image-production";
import type { Project } from "./projects";
import { narrationBasis, normalizePublishCopy, type PublishCopy } from "./publish-copy";

export const automaticStages = ["拆分分镜", "生成画面", "生成配音", "渲染成片", "生成发布文案", "生成横竖封面"] as const;
type Stage = typeof automaticStages[number];
export type AutomaticProgress = { stage: Stage; detail?: string; value?: number };
const coverRatios = ["3:4", "4:3"] as const;

async function waitForImages(ids: string[], labels: string[], signal: AbortSignal, report: (detail: string, value: number) => void) {
  const deadline = Date.now() + 15 * 60_000;
  const done = new Set<string>();
  let failures = 0;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const pending = ids.filter(id => !done.has(id));
    const states = await Promise.all(pending.map(queryImageState));
    signal.throwIfAborted();
    const failed = states.flatMap((state, index) => state.status === "failed" ? [labels[ids.indexOf(pending[index])]] : []);
    if (failed.length) throw new Error(`${failed.join("、")}生成失败。请核查服务商任务记录，再到分步工作台单独处理。重新生成会再次计费。`);
    states.forEach((state, index) => { if (imageDone(state)) done.add(pending[index]); });
    const queryError = states.some(state => state.status === "query_error");
    failures = queryError ? failures + 1 : 0;
    const ready = ids.filter(id => done.has(id)).length;
    report(`${ready}/${ids.length} 已就绪${queryError ? "，正在重查原任务" : ""}`, ready / ids.length * 100);
    if (ready === ids.length) return;
    if (failures >= 6) break;
    await sleep(5000);
  }
  throw new Error("暂时无法确认图片状态。继续生成时会查询原任务。");
}

export async function runAutomaticProduction({
  getProject, checkpoint, report, signal,
}: {
  getProject: () => Project;
  checkpoint: (patch: Partial<Project> | ((p: Project) => Partial<Project>)) => Promise<void>;
  report: (progress: AutomaticProgress) => void;
  signal: AbortSignal;
}) {
  function stage(stage: Stage, detail?: string, value?: number) {
    signal.throwIfAborted();
    report({ stage, detail, value });
  }
  let project = getProject();
  if (!project.shots.length) {
    stage("拆分分镜");
    const { shots, meta } = await streamStoryboard<{ shots: Shot[]; meta: StoryMeta }>(
      { text: project.text, ...project.config },
      progress => stage("拆分分镜", progress.stage),
    );
    if (!shots.length) throw new Error("分镜结果为空。");
    await checkpoint({ shots, meta, step: 2 });
  }

  project = getProject();
  const missing = project.shots.filter(shot => !project.tasks[shot.id]);
  for (let index = 0; index < missing.length; index += 2) {
    stage("生成画面", `提交画面 ${Math.min(index + 2, missing.length)}/${missing.length}`);
    await submitImageBatch(missing.slice(index, index + 2),
      async shot => (await api<{ id: string }>("/api/images", { json: imagePayload(project, shot), timeout: 180_000 })).id,
      (shot, id) => checkpoint(p => ({ tasks: { ...p.tasks, [shot.id]: id } })),
    );
  }
  project = getProject();
  stage("生成画面");
  await waitForImages(project.shots.map(shot => project.tasks[shot.id]), project.shots.map((_, index) => `分镜 ${index + 1}`),
    signal, (detail, value) => stage("生成画面", detail, value));

  const narration = project.shots.map(shot => shot.narration).join("").trim();
  if (!project.speechId || project.speechStale) {
    stage("生成配音");
    const speechId = await generateSpeech(narration, project.config.speechSpeed);
    await checkpoint({ speechId, speechStale: false, step: 3 });
  }

  stage("渲染成片");
  project = getProject();
  let job = project.finalVideoId ? await api<Job>(`/api/videos/${project.finalVideoId}`, { timeout: 30_000 }) : undefined;
  if (!job || job.status === "failed") {
    signal.throwIfAborted();
    job = await api<Job>("/api/videos/final", { json: { projectId: project.id }, timeout: 180_000 });
    await checkpoint({ finalVideoId: job.id, step: 3 });
  }
  while (jobActive(job)) {
    stage("渲染成片", job.stage, job.progress);
    await sleep(2000);
    signal.throwIfAborted();
    job = await api<Job>(`/api/videos/${job.id}`, { timeout: 30_000 });
  }
  if (job.status !== "completed") throw new Error(job.stage || "成片渲染失败。");
  if (job.hasCover) {
    const coverUrl = `/api/videos/${job.id}/file?type=cover`;
    if (project.coverUrl !== coverUrl) await checkpoint({ coverUrl });
  }

  project = getProject();
  if (!project.publish) {
    stage("生成发布文案");
    const copy = await api<PublishCopy>("/api/publish-copy", {
      json: { text: narration, title: project.meta.title, hook: project.meta.hook, platform: project.config.platform, genre: project.config.genre, storyboardModel: project.config.storyboardModel },
      timeout: 150_000,
    });
    await checkpoint({ publish: { ...normalizePublishCopy(copy), selected: 0, basis: narrationBasis(narration) } });
  }

  project = getProject();
  const shotId = project.covers?.shotId ?? project.shots[0].id;
  const coverText = (project.meta.coverText || project.meta.hook || project.meta.title || project.publish?.titles[0] || project.name).trim();
  for (const ratio of coverRatios) {
    if (project.covers?.tasks?.[ratio]) continue;
    stage("生成横竖封面", `提交 ${ratio} 封面`);
    const { id } = await api<{ id: string }>("/api/covers", {
      json: { projectId: project.id, ratio, shotId, coverText, title: (project.meta.coverSubtitle ?? "").trim(), previousTaskId: "" },
      timeout: 180_000,
    });
    await checkpoint(p => ({ covers: { ...p.covers, shotId, tasks: { ...p.covers?.tasks, [ratio]: id } } }));
  }
  stage("生成横竖封面");
  const coverIds = coverRatios.map(ratio => {
    const id = getProject().covers?.tasks?.[ratio];
    if (!id) throw new Error(`缺少 ${ratio} 封面任务记录。`);
    return id;
  });
  await waitForImages(coverIds, coverRatios.map(ratio => `${ratio} 封面`),
    signal, (detail, value) => stage("生成横竖封面", detail, value));
}
