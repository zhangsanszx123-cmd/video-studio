import type { Shot } from "./contracts";
import { buildFinalProps, estimateWords } from "./final-props";
import { charsPerSecond } from "./script-check";
import { slotOf, sfxPreviewUrl } from "./sfx";
import type { Project } from "./projects";
import type { TimedWord } from "./subtitles";
import type { ImageState } from "./client";
import { publicProjectApi } from "./public-workbench-types";
import { withImageVariant } from "./image-variant";

type Speech = { id: string; words: TimedWord[]; seconds: number };

/** Builds Player props from browser state: real speech timing when available, estimated timing otherwise. */
export function previewProps(project: Project, states: Record<string, ImageState>, options: { shots?: Shot[]; speech?: Speech; hook?: boolean; endCard?: boolean; publicProjectId?: string } = {}) {
  const shots = options.shots || project.shots;
  const speech = options.speech;
  const words = speech?.words.length ? speech.words : estimateWords(shots.map(s => s.narration).join(""), charsPerSecond(project.config.speechSpeed));
  const image = (shot: Shot) => { const s = states[project.tasks[shot.id]]; return s?.status === "completed" && s.url ? withImageVariant(s.url, "preview") : ""; };
  const props = buildFinalProps({
    ratio: project.config.ratio, pace: project.config.pace, style: project.config.style, shots, meta: project.meta, words, audioSeconds: speech?.seconds || 0, imageSrc: image,
    render: { ...project.render, showHook: options.hook ?? project.render.showHook, showEndCard: options.endCard ?? project.render.showEndCard },
    narrationSrc: speech ? options.publicProjectId ? publicProjectApi(project.id, "media/speech") : `/api/speech/${speech.id}` : undefined,
    bgmSrc: project.render.bgmId ? options.publicProjectId ? publicProjectApi(project.id, "media/bgm") : `/api/bgm/${project.render.bgmId}` : undefined,
    sfxSrc: name => { const slot = slotOf(name), id = project.render.sfxCustom?.[slot]; return id ? options.publicProjectId ? publicProjectApi(project.id, `media/sfx?slot=${slot}`) : `/api/sfx-custom/${id}` : sfxPreviewUrl(name); },
  });
  // Single-shot previews skip the opening, which belongs to the start of the whole video.
  return options.shots ? { ...props, intro: false } : props;
}
