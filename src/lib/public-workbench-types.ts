import type { Project } from "./projects";
import type { ImageState, Job } from "./client";
export type PublicWorkbench = { project: Project; states: Record<string, ImageState>; job?: Job; coversJob?: Job };
export const publicProjectApi = (id: string, path: string) => `/api/public/projects/${id}/${path}`;
