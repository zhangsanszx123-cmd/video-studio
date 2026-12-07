import type { Project } from "./projects";
import { packOf } from "./style-packs";
import { SFX_VERSION } from "./sfx";

/** Keep the browser's freshness check identical to the render job snapshot. */
export function renderSignature(project: Project) {
  const { shots, tasks, meta, render, config } = project;
  // Ordinary styles changed their rendered layout; old MP4s remain downloadable as historical files.
  return JSON.stringify({ shots, tasks, meta, render, ratio: config.ratio, pace: config.pace, style: config.style, speech: project.speechId, keywordSfx: false, sfxVersion: SFX_VERSION, ...(!packOf(config.style) ? { titleStrip: false } : {}), ...(packOf(config.style) === "warm" ? { warmEmphasisVersion: 3 } : {}), ...(packOf(config.style) === "comic" ? { comicHookVersion: 3 } : {}) });
}
