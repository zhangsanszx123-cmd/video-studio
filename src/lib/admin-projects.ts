import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { listAccounts } from "./accounts";
import { getProject, listProjects } from "./project-store";
import { isProjectId, type Project } from "./projects";
import { requireAdmin } from "./session";
import { inWorkspace } from "./studio-data";

const legacy = { id: "legacy", name: "旧版工作区", email: "", legacyWorkspace: true };

export const adminAccounts = cache(async () => listAccounts((await requireAdmin()).id));

async function owners() {
  const accounts = await adminAccounts();
  return accounts.some(user => user.legacyWorkspace) ? accounts : [...accounts, legacy];
}

export const adminProjects = cache(async (ownerId?: string) => {
  const workspaces = (await owners()).filter(owner => !ownerId || owner.id === ownerId);
  const lists = await Promise.all(workspaces.map(async owner => {
    const projects = await inWorkspace(owner, () => listProjects({ purgeAbandoned: false }));
    return projects.map(project => ({ project, owner }));
  }));
  return lists.flat().sort((a, b) => b.project.updatedAt - a.project.updatedAt);
});

export async function adminProjectOwner(ownerId: string) {
  const owner = (await owners()).find(item => item.id === ownerId);
  if (!owner) notFound();
  return owner;
}

export async function adminProject(ownerId: string, projectId: string) {
  const owner = await adminProjectOwner(ownerId);
  if (!isProjectId(projectId)) notFound();
  const project = await inWorkspace(owner, () => getProject(projectId)).catch(error => {
    if (error.code === "ENOENT") notFound();
    throw error;
  });
  return { owner, project };
}

export function projectStatus(project: Project) {
  if (project.finalVideoId) return "已成片";
  if (project.shots.length) return "制作中";
  return "草稿";
}

export const adminDate = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Shanghai" });
