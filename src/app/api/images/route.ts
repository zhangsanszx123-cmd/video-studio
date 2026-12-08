import { withWorkspaceMutation } from "@/lib/workspace-mutation";
import { studioRoute } from "@/lib/session";
import { rememberImageTask } from "@/lib/assets";
import { errorResponse, providerFetch, requiredEnv, toapisUrl, validText } from "@/lib/providers";
import { shotTypes } from "@/lib/contracts";
import { styleBrief } from "@/lib/visual-styles";
import { submitImageOnce } from "@/lib/image-submissions";
import { getProject } from "@/lib/project-store";
import { normalizeImageModel } from "@/lib/image-models";
import { grsaiBase, grsaiKey, grsaiImagePayload, submitGrsaiImage } from "@/lib/grsai";
export const runtime = "nodejs";
export const POST = studioRoute((request: Request) => withWorkspaceMutation(async () => {
  try {
    const body = await request.json();
    const project = await getProject(body.projectId);
    if (!project.shots.some(s => s.id === body.shotId)) throw new Error("分镜不存在，请刷新项目。");
    const scene = validText(body.prompt);
    if (!["9:16", "16:9"].includes(body.ratio)) throw new Error("请选择横屏或竖屏。");
    const bible = typeof body.visualBible === "string" ? body.visualBible.trim().slice(0, 1500) : "";
    const shotType = shotTypes.includes(body.shotType) ? body.shotType : "";
    const composition = body.ratio === "9:16" ? "竖屏9:16构图，主体位于画面中上部，底部三分之一保持简洁以便放置字幕" : "横屏16:9构图，主体在三分法位置，底部留出字幕空间";
    const style = styleBrief(body.style);
    const prompt = [
      `统一画风：${style.description}。以此为全片唯一美术风格，场景描述中若有冲突的风格词，以此处为准。`,
      bible && `全片视觉设定（人物外貌、服装、场景和色调必须与此一致）：${bible}`,
      shotType && `景别：${shotType}。`,
      `场景：${scene}`,
      `${composition}。${style.lighting}，画面有记忆点。画面中不要字幕、标题、文字、水印或标志。`,
      style.avoid && `避免：${style.avoid}。`,
    ].filter(Boolean).join("\n");
    const resolution = body.resolution ?? "1k";
    if (!["1k", "2k", "4k"].includes(resolution)) throw new Error("图片分辨率请选择1K、2K或4K。");
    const model = normalizeImageModel(project.config.imageModel);
    const useGrsai = model.startsWith("grsai:");
    const key = useGrsai ? grsaiKey() : requiredEnv("TOAPIS_API_KEY");
    const grsaiPayload = useGrsai ? grsaiImagePayload(model.slice(6), prompt, body.ratio, resolution) : undefined;
    const payload = grsaiPayload ? JSON.stringify({ provider: "grsai", node: grsaiBase(), ...grsaiPayload }) : JSON.stringify({ model: "gpt-image-2", prompt, size: body.ratio, resolution, n: 1, response_format: "url" });
    const id = await submitImageOnce({ projectId: project.id, shotId: body.shotId, previousTaskId: body.previousTaskId ?? "", payload }, async () => {
      if (grsaiPayload) return submitGrsaiImage(grsaiPayload);
      const response = await providerFetch(toapisUrl("/images/generations"), {
        method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: payload,
      });
      const data = await response.json();
      if (typeof data.id !== "string") throw new Error("未收到图片任务 ID。");
      return data.id;
    });
    await rememberImageTask(id);
    return Response.json({ id, message: "图片任务已提交，生成完成后会自动显示在分镜右侧。" });
  } catch (error) { return errorResponse(error); }
}));
