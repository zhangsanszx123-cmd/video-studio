import type { SfxSlot } from "./sfx";
import type { CaptionFont } from "./caption-fonts";
import type { StoryboardModel } from "./storyboard-models";
export const shotTypes = ["特写", "近景", "中景", "全景", "大远景"] as const;
export const motionOptions = { push: "快速推进", pull: "拉远揭示", left: "向左平移", right: "向右平移", up: "向上摇移", orbit: "旋转推进", impact: "冲击推进" } as const;
export const transitionOptions = { cut: "硬切", flash: "闪白", whip: "甩镜", zoom: "缩放冲击", glitch: "故障", fade: "淡化" } as const;
export const platforms = ["抖音", "视频号", "小红书", "B站"] as const;
export const genres = ["知识", "情感", "故事", "带货", "观点"] as const;
export const captionStyles = { douyin: "抖音黄字高亮", variety: "综艺描边", minimal: "极简白", cinema: "电影字幕", comic: "美漫描边", soft: "柔和白字" } as const;

export type ShotType = typeof shotTypes[number];
export type Motion = keyof typeof motionOptions;
export type TransitionKind = keyof typeof transitionOptions;
export type Platform = typeof platforms[number];
export type Genre = typeof genres[number];
export type CaptionStyle = keyof typeof captionStyles;

export type Shot = {
  id: number; narration: string; imagePrompt: string;
  /** Free-text camera note from the model; kept for display and legacy motion guessing. */
  camera: string;
  transition: TransitionKind;
  shotType: ShotType; motion: Motion; keywords: string[]; emotion: string;
  /** A key sentence copied from this shot's narration, shown as big centred text by styles that use it. */
  emphasis?: string;
};
export type StudioConfig = {
  imageModel?: import("./image-models").ImageModel;
  storyboardModel?: StoryboardModel;
  ratio: "9:16" | "16:9"; pace: "紧凑" | "标准"; style: string;
  shotDensity?: "精简" | "标准" | "细致"; imageResolution?: "1k" | "2k" | "4k";
  platform?: Platform; genre?: Genre;
  /** TTS speed multiplier; also scales every duration estimate made before real speech exists. */
  speechSpeed?: number;
};
export type RenderSettings = {
  narrationVolume?: number;
  captionFont?: CaptionFont;
  captionStyle: CaptionStyle; captionSize: number; captionPosition: number;
  bgmId?: string; bgmVolume: number; showHook: boolean; showEndCard: boolean; showProgress: boolean;
  sfx: boolean; sfxVolume: number;
  /** Legacy category switches, retained for saved-project migration. */
  sfxTransition: boolean; sfxKeyword: boolean; sfxOpening: boolean; sfxEnding: boolean;
  /** Independent switches, one per sound in the shared library. */
  sfxEnabled?: Partial<Record<SfxSlot, boolean>>;
  /** User-uploaded replacements for built-in effects, keyed by slot. */
  sfxCustom?: Partial<Record<SfxSlot, string>>;
  /** Fixed corner text such as a disclaimer; empty hides it. */
  watermark?: string;
};
export type StoryMeta = { title: string; hook: string; coverText: string; coverSubtitle?: string; visualBible: string };

export function isKey<T extends object>(map: T, value: unknown): value is keyof T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(map, value);
}

export function guessMotion(camera: string): Motion {
  if (isKey(motionOptions, camera)) return camera;
  if (/拉远|拉镜|后退/.test(camera)) return "pull";
  if (/环绕|旋转/.test(camera)) return "orbit";
  if (/冲击|猛推|急推/.test(camera)) return "impact";
  if (/上摇|向上|俯视/.test(camera)) return "up";
  if (/左/.test(camera)) return "left";
  if (/横|右/.test(camera)) return "right";
  return "push";
}

export function guessTransition(text: string): TransitionKind {
  if (/闪|白/.test(text)) return "flash";
  if (/甩|摇/.test(text)) return "whip";
  if (/缩放|推|冲/.test(text)) return "zoom";
  if (/故障|噪/.test(text)) return "glitch";
  if (/淡|溶|叠/.test(text)) return "fade";
  return "cut";
}
