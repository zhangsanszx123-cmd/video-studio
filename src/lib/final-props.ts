import type { CaptionStyle, Motion, RenderSettings, Shot, ShotType, StoryMeta, TransitionKind } from "./contracts";
import type { TimedWord } from "./subtitles";
import { alignShots, kineticCaptions, type KineticCaption } from "./timeline";

export const FPS = 30;
export const TRANSITION_FRAMES = 10;
export const END_CARD_SECONDS = 2;
export const HOOK_SECONDS = 2.4;

export type FinalShot = { id: number; src: string; motion: Motion; shotType: ShotType; transition: TransitionKind; from: number; duration: number };
export type FinalVideoProps = {
  ratio: "9:16" | "16:9"; durationInFrames: number; shots: FinalShot[]; captions: KineticCaption[];
  narrationSrc?: string; bgmSrc?: string; bgmVolume: number; speech: [number, number][];
  hook: string; title: string; coverText: string; endCardFrames: number;
  captionStyle: CaptionStyle; captionSize: number; captionPosition: number; showProgress: boolean;
};

/** Synthetic timestamps at a typical Mandarin narration pace, so previews work before TTS exists. */
export function estimateWords(text: string, charsPerSecond = 4.5): TimedWord[] {
  const words: TimedWord[] = []; let t = 0.2;
  for (const ch of Array.from(text)) {
    if (/[\s\p{P}\p{S}]/u.test(ch)) {
      if (words.length) words[words.length - 1].word += ch;
      t += /[。！？!?；;]/.test(ch) ? 0.45 : /[，,、：:]/.test(ch) ? 0.18 : 0;
      continue;
    }
    words.push({ word: ch, startTime: t, endTime: t + 1 / charsPerSecond }); t += 1 / charsPerSecond;
  }
  return words;
}

export function buildFinalProps(input: {
  ratio: "9:16" | "16:9"; shots: Shot[]; meta: StoryMeta; render: RenderSettings; words: TimedWord[]; audioSeconds: number;
  imageSrc: (shot: Shot) => string; narrationSrc?: string; bgmSrc?: string;
}): FinalVideoProps {
  const { ratio, shots, meta, render, words } = input;
  const spoken = Math.max(input.audioSeconds, words.at(-1)?.endTime ?? 0, 0.5);
  const endCardFrames = render.showEndCard ? Math.round(END_CARD_SECONDS * FPS) : 0;
  const tail = render.showEndCard ? 0 : 0.4;
  const timings = alignShots(shots, words, spoken + tail);
  const speechFrames = Math.ceil((spoken + tail) * FPS);
  const finalShots: FinalShot[] = shots.map((shot, i) => {
    const from = Math.round(timings[i].start * FPS);
    const end = i + 1 < shots.length ? Math.round(timings[i + 1].start * FPS) : speechFrames + endCardFrames;
    return { id: shot.id, src: input.imageSrc(shot), motion: shot.motion, shotType: shot.shotType, transition: i === 0 ? "cut" : shot.transition, from, duration: Math.max(1, end - from) };
  });
  const keywords = shots.flatMap(s => s.keywords);
  const captions = kineticCaptions(words, keywords, ratio === "9:16" ? 12 : 18);
  return {
    ratio, durationInFrames: speechFrames + endCardFrames, shots: finalShots, captions,
    narrationSrc: input.narrationSrc, bgmSrc: render.bgmId ? input.bgmSrc : undefined, bgmVolume: render.bgmVolume,
    speech: captions.map(c => [c.start, c.end]),
    hook: render.showHook ? meta.hook.trim() : "", title: meta.title.trim(), coverText: (meta.coverText || meta.hook || meta.title).trim(),
    endCardFrames, captionStyle: render.captionStyle, captionSize: render.captionSize, captionPosition: render.captionPosition, showProgress: render.showProgress,
  };
}
