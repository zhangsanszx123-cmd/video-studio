import type { CaptionStyle, Motion, RenderSettings, Shot, ShotType, StoryMeta, TransitionKind } from "./contracts";
import type { SfxName } from "./sfx";
import type { TimedWord } from "./subtitles";
import { alignShots, kineticCaptions, type KineticCaption } from "./timeline";

export const FPS = 30;
export const TRANSITION_FRAMES = 10;
export const END_CARD_SECONDS = 2;
export const HOOK_SECONDS = 2.4;
const TRANSITION_SFX_GAP = 4 * FPS;
const KEYWORD_SFX_GAP = 8 * FPS;
const KEYWORD_GAP_FROM_TRANSITION = 3 * FPS;
const OPENING_GAIN = 0.7;
const OPENING_QUIET_FRAMES = FPS;

export type FinalShot = { id: number; src: string; motion: Motion; shotType: ShotType; transition: TransitionKind; from: number; duration: number };
export type FinalVideoProps = {
  ratio: "9:16" | "16:9"; durationInFrames: number; shots: FinalShot[]; captions: KineticCaption[];
  narrationSrc?: string; bgmSrc?: string; bgmVolume: number; speech: [number, number][];
  hook: string; title: string; coverText: string; endCardFrames: number;
  captionStyle: CaptionStyle; captionSize: number; captionPosition: number; showProgress: boolean;
  sfx: SfxCue[]; sfxVolume: number;
};
export type SfxCue = { name: SfxName; src: string; frame: number; gain?: number };

/** Leave quiet stretches between effects, giving transitions priority over keywords. */
export function sfxCues(shots: FinalShot[], options: { captions?: KineticCaption[]; src: (name: SfxName) => string; opening?: boolean }): SfxCue[] {
  const transitions: Omit<SfxCue, "src">[] = [];
  for (const shot of shots.slice(1)) {
    const moving = shot.transition === "whip" || shot.transition === "zoom";
    const hard = shot.transition === "flash" || shot.transition === "glitch";
    if (!moving && !hard) continue;
    const frame = moving ? shot.from - 8 : shot.from;
    const previous = transitions.at(-1);
    if (frame < 0 || (previous && frame - previous.frame < TRANSITION_SFX_GAP)) continue;
    transitions.push({ name: moving ? "whoosh" : "hit", frame });
  }
  const cues: Omit<SfxCue, "src">[] = [...transitions];
  // The hook text punches in on frame 0; give it an impact hit and keep keyword pops out of its way.
  if (options.opening) cues.push({ name: "hit", frame: 0, gain: OPENING_GAIN });
  let previousKeyword = -Infinity;
  for (const caption of options.captions ?? []) {
    for (const word of caption.words) {
      if (!word.keywordStart) continue;
      const frame = Math.ceil(word.start * FPS);
      if (frame - previousKeyword < KEYWORD_SFX_GAP) continue;
      if (options.opening && frame < OPENING_QUIET_FRAMES) continue;
      if (transitions.some(cue => Math.abs(frame - cue.frame) < KEYWORD_GAP_FROM_TRANSITION)) continue;
      cues.push({ name: "pop", frame, gain: 0.35 });
      previousKeyword = frame;
    }
  }
  return cues.sort((a, b) => a.frame - b.frame).map(cue => ({ ...cue, src: options.src(cue.name) }));
}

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
  imageSrc: (shot: Shot) => string; narrationSrc?: string; bgmSrc?: string; sfxSrc?: (name: SfxName) => string;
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
  const hook = render.showHook ? meta.hook.trim() : "";
  const sfx = render.sfx && input.sfxSrc ? sfxCues(finalShots, { captions, src: input.sfxSrc, opening: !!hook }) : [];
  return {
    sfx, sfxVolume: render.sfxVolume,
    ratio, durationInFrames: speechFrames + endCardFrames, shots: finalShots, captions,
    narrationSrc: input.narrationSrc, bgmSrc: render.bgmId ? input.bgmSrc : undefined, bgmVolume: render.bgmVolume,
    speech: captions.map(c => [c.start, c.end]),
    hook, title: meta.title.trim(), coverText: (meta.coverText || meta.hook || meta.title).trim(),
    endCardFrames, captionStyle: render.captionStyle, captionSize: render.captionSize, captionPosition: render.captionPosition, showProgress: render.showProgress,
  };
}
