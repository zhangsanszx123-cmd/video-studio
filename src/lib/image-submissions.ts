import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { workspaceRoot } from "./studio-data";
import { withLock } from "./lock";
import { validTaskId } from "./assets";
import { isProjectId } from "./projects";

const uncertain = "上次生图提交结果尚未确认，已阻止重复提交以避免再次计费。请先核查服务商任务记录，不要重新创建任务。";

/** Persist the intent before contacting the provider. An ambiguous request is never retried. */
export async function submitImageOnce(input: { projectId: string; shotId: number; previousTaskId: string; payload: string }, submit: () => Promise<string>) {
  if (!isProjectId(input.projectId) || !Number.isSafeInteger(input.shotId) || input.shotId < 1) throw new Error("生图所属项目或分镜无效。");
  if (input.previousTaskId) validTaskId(input.previousTaskId);
  const directory = path.join(workspaceRoot(), "image-submissions", input.projectId, String(input.shotId));
  const signature = createHash("sha256").update(JSON.stringify([input.previousTaskId, input.payload])).digest("hex");
  const receipt = path.join(directory, `${signature}.json`);
  const pending = path.join(directory, "pending.json");
  return withLock(`image-submission:${directory}`, async () => {
    try {
      const saved = JSON.parse(await readFile(receipt, "utf8")) as { id: string };
      return validTaskId(saved.id);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    await mkdir(directory, { recursive: true });
    try { await writeFile(pending, JSON.stringify({ signature, createdAt: Date.now() }), { flag: "wx" }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error(uncertain); throw error; }
    // Keep the pending record on any failure, including a crash or a lost response.
    // Even an HTTP error does not prove the provider did not accept or charge the request.
    try {
      const id = validTaskId(await submit());
      await writeFile(receipt, JSON.stringify({ id }), { flag: "wx" });
      await unlink(pending);
      return id;
    } catch { throw new Error(uncertain); }
  });
}
