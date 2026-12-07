import { readFile } from "node:fs/promises";
import path from "node:path";
import { withWorkspaceMutation } from "@/lib/workspace-mutation";
import { studioRoute } from "@/lib/session";
import { assetTypes, ensureImageAsset, rememberImageTask } from "@/lib/assets";
import { buildCoverPrompt, type CoverAspect } from "@/lib/cover-prompt";
import { submitImageOnce } from "@/lib/image-submissions";
import { getProject } from "@/lib/project-store";
import { errorResponse, providerFetch, requiredEnv, toapisUrl } from "@/lib/providers";
export const runtime = "nodejs";

const COVER_SHOT_SLOT: Record<CoverAspect, number> = { "3:4": 10034, "4:3": 10043 };

async function uploadReferenceImage(file: string, apiKey: string): Promise<string> {
  const bytes = await readFile(file);
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = assetTypes[ext] || "image/png";
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mime }), `cover-source.${ext || "png"}`);
  const response = await providerFetch(toapisUrl("/uploads/images"), {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const data = await response.json();
  const url = data?.data?.url ?? data?.url;
  if (typeof url !== "string" || !url.startsWith("http")) throw new Error("上传封面底图到服务商失败，未收到图片地址。");
  return url;
}

/** Generates a 3:4 or 4:3 AI cover image by uploading the chosen shot image and applying unified cover typography. */
export const POST = studioRoute((request: Request) => withWorkspaceMutation(async () => {
  try {
    const body = await request.json();
    const project = await getProject(body.projectId);
    if (!project.shots.length) throw new Error("请先拆分分镜。");
    const ratio: CoverAspect = body.ratio === "4:3" ? "4:3" : body.ratio === "3:4" ? "3:4" : (() => { throw new Error("封面比例仅支持 3:4 或 4:3。"); })();
    const requestedShotId = Number(body.shotId);
    const shot = project.shots.find(s => s.id === (Number.isInteger(requestedShotId) ? requestedShotId : project.covers?.shotId) && project.tasks[s.id])
      ?? project.shots.find(s => project.tasks[s.id]);
    if (!shot) throw new Error("还没有可用的分镜图片，请先生成分镜画面再制作封面。");
    const sourceTaskId = project.tasks[shot.id];
    const sourceFile = await ensureImageAsset(sourceTaskId).catch(() => { throw new Error("封面所用的分镜原图尚未就绪，请先确认该镜头生图完成。"); });

    const coverText = (typeof body.coverText === "string" ? body.coverText : project.meta.coverText || project.meta.hook || project.meta.title).trim();
    const subtitle = (typeof body.title === "string" ? body.title : project.meta.title).trim();
    if (!coverText && !subtitle) throw new Error("请先填写封面大字或副标题。");

    const customPrompt = typeof body.customPrompt === "string" ? body.customPrompt.trim().slice(0, 4000) : "";
    const prompt = customPrompt || buildCoverPrompt({
      coverText: coverText || subtitle,
      subtitle: coverText ? subtitle : "",
      ratio,
    });
    const rawResolution = project.config.imageResolution ?? "1k";
    const resolution = ["1k", "2k", "4k"].includes(rawResolution) ? rawResolution : "1k";
    const key = requiredEnv("TOAPIS_API_KEY");
    const dedupPayload = JSON.stringify({ model: "gpt-image-2", sourceTaskId, prompt, size: ratio, resolution, n: 1, response_format: "url" });
    const previousTaskId = typeof body.previousTaskId === "string" ? body.previousTaskId : project.covers?.tasks?.[ratio] ?? "";

    const id = await submitImageOnce({ projectId: project.id, shotId: COVER_SHOT_SLOT[ratio], previousTaskId, payload: dedupPayload }, async () => {
      const imageUrl = await uploadReferenceImage(sourceFile, key);
      const bodyPayload = JSON.stringify({ model: "gpt-image-2", prompt, image_urls: [imageUrl], size: ratio, resolution, n: 1, response_format: "url" });
      const response = await providerFetch(toapisUrl("/images/generations"), {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: bodyPayload,
      });
      const data = await response.json();
      if (typeof data.id !== "string") throw new Error("未收到封面图片任务 ID。");
      return data.id;
    });
    await rememberImageTask(id);
    return Response.json({ id, ratio, prompt, message: `${ratio} 封面生成任务已提交。` });
  } catch (error) { return errorResponse(error); }
}));
