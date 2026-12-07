import type { CaptionStyle, Motion, RenderSettings, Shot, ShotType, StoryMeta, TransitionKind } from "./contracts";
import { resolveSfxEnabled, slotOf, sfxBaseGain, type SfxEnabled, type SfxName } from "./sfx";
import type { TimedWord } from "./subtitles";
import { alignShots, kineticCaptions, spanTimes, type KineticCaption } from "./timeline";
import { packLooks, packOf, type Pack } from "./style-packs";
import { normalizeCaptionFont, type CaptionFont } from "./caption-fonts";
import { normalizeNarrationVolume } from "./audio-volume";

export const FPS = 30;
export const TRANSITION_FRAMES = 10;
export const END_CARD_SECONDS = 2;
export const HOOK_SECONDS = 2.4;
const TRANSITION_SFX_GAP = 4 * FPS;
const KEYWORD_SFX_GAP = 8 * FPS;
const KEYWORD_GAP_FROM_TRANSITION = 3 * FPS;
const OPENING_GAIN = 0.7;
const OPENING_QUIET_FRAMES = FPS;
const ENDING_GAIN = 0.8;
const SPEECH_DUCK = 0.7;
const ACCENT_GAP = 36;
const MAX_ACCENTS = 3;

export type FinalShot = {
  id: number; src: string; motion: Motion; shotType: ShotType; transition: TransitionKind; from: number; duration: number;
  /** Local frames of highlighted keywords, where the camera punches in on the beat. */
  accents?: number[];
  /** How the next shot enters, so this one can leave in sync (pushed out by a whip, flown through by a zoom). */
  exit?: TransitionKind;
};
export type FinalVideoProps = {
  narrationVolume?: number;
  captionFont?: CaptionFont;
  ratio: "9:16" | "16:9"; durationInFrames: number; shots: FinalShot[]; captions: KineticCaption[];
  narrationSrc?: string; bgmSrc?: string; bgmVolume: number; speech: [number, number][];
  hook: string; title: string; coverText: string; endCardFrames: number;
  captionStyle: CaptionStyle; captionSize: number; captionPosition: number; showProgress: boolean;
  sfx: SfxCue[]; sfxVolume: number;
  /** Camera energy: 1 for 紧凑, lower for 舒缓. */
  intensity?: number;
  /** Packaged styles replace the opening hook, grain and punch-ins with their own. */
  pack?: Pack; transitionFrames?: number; hookSeconds?: number;
  watermark?: string; emphases?: EmphasisCue[];
  /** false skips the packaged opening (single-shot previews). */
  intro?: boolean;
};
export type EmphasisCue = { lines: string[]; start: number; end: number; look: number };
export type SfxCue = { name: SfxName; src: string; frame: number; gain?: number };

export type SfxGroups = { transition: boolean; keyword: boolean; opening: boolean; ending: boolean };
const POP_ROTATION = ["pop", "pop2", "pop3"] as const;

/**
 * Plans sound effects: each transition kind has its own sound, impact moves get a thud, keywords rotate
 * through pitch variants, and cues that land on speech are lowered so they never cover the voice.
 * Quiet stretches are left between effects, giving transitions priority over keywords.
 */
export function sfxCues(shots: FinalShot[], options: { captions?: KineticCaption[]; src: (name: SfxName) => string; opening?: boolean; endingFrame?: number; groups?: Partial<SfxGroups>; enabled?: Partial<SfxEnabled>; speech?: [number, number][] }): SfxCue[] {
  const groups: SfxGroups = { transition: true, keyword: true, opening: true, ending: true, ...options.groups };
  const enabled = (name: SfxName) => options.enabled?.[slotOf(name)] !== false;
  const transitions: Omit<SfxCue, "src">[] = [];
  if (groups.transition) for (const shot of shots.slice(1)) {
    const moving = shot.transition === "whip" || shot.transition === "zoom";
    const gentle = (shot.transition === "cut" || shot.transition === "fade") && shot.motion !== "impact";
    const name: SfxName | undefined = moving || gentle ? "whoosh" : shot.transition === "flash" ? "shimmer" : shot.transition === "glitch" ? "glitch" : shot.motion === "impact" ? "thud" : undefined;
    if (!name || !enabled(name)) continue;
    const frame = moving ? shot.from - 8 : shot.from;
    const previous = transitions.at(-1);
    if (frame < 0 || (previous && frame - previous.frame < TRANSITION_SFX_GAP)) continue;
    transitions.push({ name, frame, ...(gentle ? { gain: .65 } : {}) });
  }
  const cues: Omit<SfxCue, "src">[] = [...transitions];
  // The hook text punches in on frame 0; give it an impact hit and keep keyword pops out of its way.
  const opening = !!options.opening && groups.opening && enabled("hit");
  if (opening) cues.push({ name: "hit", frame: 0, gain: OPENING_GAIN });
  let previousKeyword = -Infinity, popIndex = 0;
  if (groups.keyword && enabled("pop")) for (const caption of options.captions ?? []) {
    for (const word of caption.words) {
      if (!word.keywordStart) continue;
      const frame = Math.ceil(word.start * FPS);
      if (frame - previousKeyword < KEYWORD_SFX_GAP) continue;
      if (opening && frame < OPENING_QUIET_FRAMES) continue;
      if (transitions.some(cue => Math.abs(frame - cue.frame) < KEYWORD_GAP_FROM_TRANSITION)) continue;
      cues.push({ name: POP_ROTATION[popIndex++ % POP_ROTATION.length], frame, gain: 0.35 });
      previousKeyword = frame;
    }
  }
  if (groups.ending && enabled("ding") && options.endingFrame !== undefined) cues.push({ name: "ding", frame: options.endingFrame + 6, gain: ENDING_GAIN });
  const spoken = (frame: number) => (options.speech ?? []).some(([start, end]) => frame / FPS >= start && frame / FPS <= end);
  return cues.sort((a, b) => a.frame - b.frame).map(cue => {
    const ducked = cue.frame > 0 && cue.name !== "ding" && spoken(cue.frame) ? SPEECH_DUCK : 1;
    return { ...cue, gain: Math.round((cue.gain ?? 1) * sfxBaseGain[cue.name] * ducked * 1000) / 1000, src: options.src(cue.name) };
  });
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

/** Keyword beats inside a shot (local frames), spaced out and kept clear of the shot edges and transitions. */
export function keywordAccents(beats: number[], shot: Pick<FinalShot, "from" | "duration">) {
  const out: number[] = [];
  for (const beat of beats) {
    const local = beat - shot.from;
    if (local < TRANSITION_FRAMES || local > shot.duration - 6) continue;
    if (out.length && local - out[out.length - 1] < ACCENT_GAP) continue;
    out.push(local);
    if (out.length === MAX_ACCENTS) break;
  }
  return out;
}

const plainChars = (text: string) => Array.from(text.replace(/[\s\p{P}\p{S}]/gu, ""));
const EMPHASIS_MIN_SECONDS = 1.8, EMPHASIS_HOLD = 0.6;

/** Character offsets where a Chinese text may break without cutting a word in half. */
function wordBreaks(text: string): number[] {
  try {
    const pieces = Array.from(new Intl.Segmenter("zh", { granularity: "word" }).segment(text));
    const breaks: number[] = [];
    let offset = 0;
    for (const s of pieces.slice(0, -1)) { offset += Array.from(s.segment).length; breaks.push(offset); }
    return breaks;
  } catch { return []; }
}

/** Breaks a short Chinese title into at most two balanced lines at a word boundary. */
export function splitTitle(text: string, perLine = 8): string[] {
  const chars = Array.from(text);
  if (chars.length <= perLine) return [text];
  let best = -1, score = Infinity;
  for (const b of wordBreaks(text)) {
    if (b < 1 || b > chars.length - 2) continue;
    const s = Math.abs(b - chars.length / 2);
    if (s < score || (s === score && b > best)) { score = s; best = b; }
  }
  if (best < 0) best = Math.ceil(chars.length / 2);
  return [chars.slice(0, best).join(""), chars.slice(best).join("")];
}

/** Splits a key sentence into at most two lines, preferring a break at punctuation near the middle. */
export function emphasisLines(text: string, perLine = 11): string[] {
  const chars = Array.from(text.replace(/[\s。！？!?；;…]+$/u, ""));
  if (chars.length <= perLine) return [chars.join("")];
  let best = -1, score = Infinity;
  chars.forEach((c, i) => { if (/[，,、：:；;！？!?。]/.test(c) && i > 1 && i < chars.length - 2 && Math.abs(i + 1 - chars.length / 2) < score) { score = Math.abs(i + 1 - chars.length / 2); best = i + 1; } });
  if (best < 0) return splitTitle(chars.join(""), perLine);
  return [chars.slice(0, best).join("").replace(/[，,、：:；;]$/, ""), chars.slice(best).join("")];
}

/** Places each shot's key sentence on the speech timeline; overlapping ones are dropped and none covers the hook. */
export function emphasisCues(shots: Pick<Shot, "narration" | "emphasis">[], words: TimedWord[], notBefore = 0): EmphasisCue[] {
  const spans: { from: number; to: number; text: string }[] = [];
  let offset = 0;
  for (const shot of shots) {
    const own = plainChars(shot.narration), key = plainChars(shot.emphasis || "");
    const at = key.length ? own.join("").indexOf(key.join("")) : -1;
    // indexOf works on UTF-16 units; convert back to a character offset.
    if (at >= 0) { const from = offset + Array.from(own.join("").slice(0, at)).length; spans.push({ from, to: from + key.length, text: shot.emphasis! }); }
    offset += own.length;
  }
  const times = spanTimes(words, offset, spans);
  const cues: EmphasisCue[] = [];
  spans.forEach((span, i) => {
    const t = times[i];
    if (!t) return;
    const start = Math.max(t.start, notBefore), previous = cues.at(-1);
    if (start >= t.end) return;
    // The previous sentence makes way for the next one, unless that would cut it too short.
    if (previous && start < previous.end + 0.1) {
      if (start - 0.1 - previous.start < EMPHASIS_MIN_SECONDS * 0.6) return;
      previous.end = start - 0.1;
    }
    cues.push({ lines: emphasisLines(span.text), start, end: Math.max(t.end + EMPHASIS_HOLD, start + EMPHASIS_MIN_SECONDS), look: cues.length % 3 });
  });
  return cues;
}

const GENTLE_MOTION: Partial<Record<Motion, Motion>> = { impact: "push", orbit: "push" };

export function buildFinalProps(input: {
  ratio: "9:16" | "16:9"; shots: Shot[]; meta: StoryMeta; render: RenderSettings; words: TimedWord[]; audioSeconds: number;
  imageSrc: (shot: Shot) => string; narrationSrc?: string; bgmSrc?: string; sfxSrc?: (name: SfxName) => string; pace?: "紧凑" | "标准";
  style?: string;
}): FinalVideoProps {
  const { ratio, shots, meta, render, words } = input;
  const pack = packOf(input.style), look = pack ? packLooks[pack] : undefined;
  const spoken = Math.max(input.audioSeconds, words.at(-1)?.endTime ?? 0, 0.5);
  const endCardFrames = render.showEndCard ? Math.round(END_CARD_SECONDS * FPS) : 0;
  const tail = render.showEndCard ? 0 : 0.4;
  const timings = alignShots(shots, words, spoken + tail);
  const speechFrames = Math.ceil((spoken + tail) * FPS);
  const finalShots: FinalShot[] = shots.map((shot, i) => {
    const from = Math.round(timings[i].start * FPS);
    const end = i + 1 < shots.length ? Math.round(timings[i + 1].start * FPS) : speechFrames + endCardFrames;
    const motion = look ? GENTLE_MOTION[shot.motion] ?? shot.motion : shot.motion;
    return { id: shot.id, src: input.imageSrc(shot), motion, shotType: shot.shotType, transition: i === 0 ? "cut" : look ? look.transition : shot.transition, from, duration: Math.max(1, end - from) };
  });
  const keywords = shots.flatMap(s => s.keywords);
  const captions = kineticCaptions(words, keywords, ratio === "9:16" ? 12 : 18);
  const beats = captions.flatMap(c => c.words.filter(w => w.keywordStart).map(w => Math.ceil(w.start * FPS)));
  finalShots.forEach((shot, i) => {
    shot.exit = finalShots[i + 1]?.transition;
    shot.accents = look ? [] : keywordAccents(beats, shot);
  });
  const hook = render.showHook ? meta.hook.trim() : "";
  const packed: Partial<FinalVideoProps> = look ? {
    pack, transitionFrames: look.transitionFrames, hookSeconds: look.hookSeconds,
    emphases: look.emphasis ? emphasisCues(shots, words, hook ? look.hookSeconds : 0) : [],
  } : {};
  const watermark = render.watermark?.trim();
  const enabled = resolveSfxEnabled(render);
  const sfx = render.sfx && input.sfxSrc ? sfxCues(finalShots, { captions, src: input.sfxSrc, opening: !!hook, endingFrame: endCardFrames > 0 ? speechFrames : undefined, speech: captions.map(c => [c.start, c.end]), enabled, groups: { keyword: false } }) : [];
  // Sound follows visible key sentences, independently of the selected visual style.
  if (enabled.pop && render.sfx && input.sfxSrc) {
    for (const cue of packed.emphases ?? []) {
      const frame = Math.ceil(cue.start * FPS);
      // Replace any nearby effect so a title arrival never doubles the sound on the same beat.
      for (let i = sfx.length - 1; i >= 0; i--) if (Math.abs(sfx[i].frame - frame) < FPS * .25) sfx.splice(i, 1);
      sfx.push({ name: "pop", frame, src: input.sfxSrc("pop"), gain: .65 * SPEECH_DUCK });
    }
    sfx.sort((a, b) => a.frame - b.frame);
  }
  return {
    sfx, sfxVolume: render.sfxVolume,
    ratio, durationInFrames: speechFrames + endCardFrames, shots: finalShots, captions,
    narrationSrc: input.narrationSrc, narrationVolume: normalizeNarrationVolume(render.narrationVolume), bgmSrc: render.bgmId ? input.bgmSrc : undefined, bgmVolume: render.bgmVolume,
    speech: captions.map(c => [c.start, c.end]),
    hook, title: meta.title.trim(), coverText: (meta.coverText || meta.hook || meta.title).trim(),
    intensity: input.pace === "标准" ? 0.6 : 1,
    endCardFrames, captionFont: normalizeCaptionFont(render.captionFont), captionStyle: render.captionStyle, captionSize: render.captionSize, captionPosition: render.captionPosition, showProgress: render.showProgress,
    ...packed, ...(watermark ? { watermark } : {}),
  };
}
