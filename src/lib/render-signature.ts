import type { Project } from "./projects";

/** Keep the browser's freshness check identical to the render job snapshot. */
export function renderSignature(project: Project) {
  const { shots, tasks, meta, render, config } = project;
  return JSON.stringify({ shots, tasks, meta, render, ratio: config.ratio, pace: config.pace, style: config.style, speech: project.speechId });
}
