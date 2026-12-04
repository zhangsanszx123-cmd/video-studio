"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminProjectOwner } from "@/lib/admin-projects";
import { ConflictError, deleteProject, updateProject } from "@/lib/project-store";
import { isProjectId } from "@/lib/projects";
import { inWorkspace } from "@/lib/studio-data";

type ProjectActionState = { error?: string; success?: string };

export async function renameManagedProject(ownerId: string, projectId: string, _state: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const owner = await adminProjectOwner(ownerId);
  const name = form.get("name");
  const revision = Number(form.get("revision"));
  if (!isProjectId(projectId) || typeof name !== "string" || !name.trim() || name.length > 80 || !Number.isSafeInteger(revision)) {
    return { error: "请输入 1 到 80 个字符的项目名称。" };
  }
  try {
    await inWorkspace(owner, () => updateProject(projectId, { name, revision }));
  } catch (error) {
    return { error: error instanceof ConflictError ? error.message : "无法保存项目，请刷新后重试。" };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/projects");
  revalidatePath(`/admin/projects/${ownerId}/${projectId}`);
  revalidatePath("/");
  return { success: "项目名称已保存。" };
}

export async function removeManagedProject(ownerId: string, projectId: string, _state: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const owner = await adminProjectOwner(ownerId);
  if (!isProjectId(projectId) || form.get("confirm") !== "yes") return { error: "请确认永久删除项目。" };
  try {
    await inWorkspace(owner, () => deleteProject(projectId));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return { error: "删除失败，请稍后重试。" };
  }
  revalidatePath("/admin");
  revalidatePath("/admin/projects");
  revalidatePath("/");
  redirect(`/admin/projects?owner=${encodeURIComponent(ownerId)}`);
}
