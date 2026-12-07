import type { RenderSettings, StudioConfig, TransitionKind } from "./contracts";
import { defaultConfig, defaultRender } from "./projects";
import { allVisualStyles, normalizeVisualStyle, type Pack } from "./visual-styles";

export type { Pack };

/** How a packaged style assembles the video, as opposed to the default "viral" packaging. */
export type PackLook = {
  /** Every shot after the first enters this way. */
  transition: TransitionKind; transitionFrames: number;
  hook: "red" | "white"; hookSeconds: number;
  /** Big centred key sentences in the middle of the video. */
  emphasis: boolean;
};
export const packLooks: Record<Pack, PackLook> = {
  comic: { transition: "cut", transitionFrames: 10, hook: "red", hookSeconds: 5, emphasis: false },
  warm: { transition: "fade", transitionFrames: 15, hook: "white", hookSeconds: 1.8, emphasis: true },
};

const PACK_KEYS = ["captionStyle", "captionSize", "captionPosition", "showHook", "showProgress", "showEndCard", "sfxTransition", "sfxKeyword", "sfxOpening", "sfxEnding", "watermark"] as const;
type PackRender = Pick<RenderSettings, typeof PACK_KEYS[number]>;
const packRender: Record<Pack, PackRender> = {
  comic: { captionStyle: "comic", captionSize: 62, captionPosition: 89, showHook: true, showProgress: false, showEndCard: false, sfxTransition: false, sfxKeyword: false, sfxOpening: true, sfxEnding: false, watermark: "仅代表个人观点，无任何不良导向" },
  warm: { captionStyle: "soft", captionSize: 70, captionPosition: 92, showHook: true, showProgress: false, showEndCard: false, sfxTransition: false, sfxKeyword: false, sfxOpening: true, sfxEnding: false, watermark: "视频含AI生成内容" },
};
const packDensity: Record<Pack, NonNullable<StudioConfig["shotDensity"]>> = { comic: "精简", warm: "标准" };

export function packOf(style: unknown): Pack | undefined {
  // Missing styles in legacy render props must not gain packaging when the new-project default changes.
  if (typeof style !== "string" || !style.trim()) return undefined;
  const name = normalizeVisualStyle(style);
  return allVisualStyles.find(s => s.name === name)?.pack;
}

/** Render settings a style starts from: its pack's packaging, or the regular defaults. */
export function renderDefaults(pack: Pack | undefined): PackRender {
  if (pack) return packRender[pack];
  return Object.fromEntries(PACK_KEYS.map(k => [k, defaultRender[k]])) as PackRender;
}

/**
 * Switches the style. Entering or leaving a packaged style also resets the packaging settings and shot
 * density to that style's defaults; BGM, sound-effect uploads and volumes are kept.
 */
export function applyStyle(project: { config: StudioConfig; render: RenderSettings }, style: string) {
  const before = packOf(project.config.style), after = packOf(style);
  if (before === after) return { config: { ...project.config, style }, render: project.render };
  return {
    config: { ...project.config, style, shotDensity: after ? packDensity[after] : defaultConfig.shotDensity },
    render: { ...project.render, ...renderDefaults(after) },
  };
}
