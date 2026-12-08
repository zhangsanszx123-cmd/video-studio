import { readFile } from "node:fs/promises";
import path from "node:path";
import { withWorkspaceMutation } from "@/lib/workspace-mutation";
import { studioRoute } from "@/lib/session";
import { assetTypes, ensureImageAsset, rememberImageTask } from "@/lib/assets";
import { buildCoverPrompt, type CoverAspect } from "@/lib/cover-prompt";
import { submitImageOnce } from "@/lib/image-submissions";
import { getProject } from "@/lib/project-store";
import { errorResponse } from "@/lib/providers";
import { grsaiBase, grsaiKey, grsaiImagePayload, submitGrsaiImage } from "@/lib/grsai";
export const runtime = "nodejs";

const COVER_SHOT_SLOT: Record<CoverAspect, number> = { "3:4": 10034, "4:3": 10043 };

/** Covers always use Grsai GPT Image 2.6 with the chosen shot as a reference. */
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
    grsaiKey();
    const grsaiPayload = grsaiImagePayload("gpt-image-2.6", prompt, ratio, "1k");
    const dedupPayload = JSON.stringify({ provider: "grsai", node: grsaiBase(), sourceTaskId, ...grsaiPayload });
    const previousTaskId = typeof body.previousTaskId === "string" ? body.previousTaskId : project.covers?.tasks?.[ratio] ?? "";

    const id = await submitImageOnce({ projectId: project.id, shotId: COVER_SHOT_SLOT[ratio], previousTaskId, payload: dedupPayload }, async () => {
      const bytes = await readFile(sourceFile);
      const mime = assetTypes[path.extname(sourceFile).slice(1)] || "image/png";
      return submitGrsaiImage({ ...grsaiPayload, images: [`data:${mime};base64,${bytes.toString("base64")}`] });
    });
    await rememberImageTask(id);
    return Response.json({ id, ratio, prompt, message: `${ratio} 封面生成任务已提交。` });
  } catch (error) { return errorResponse(error); }
}));
