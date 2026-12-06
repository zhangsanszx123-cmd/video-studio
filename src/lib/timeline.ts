import type { Shot } from "./contracts";
import type { Caption, TimedWord } from "./subtitles";

const plain = (text: string) => Array.from(text.replace(/[\s\p{P}\p{S}]/gu, ""));
const valid = (w: TimedWord) => typeof w.word === "string" && Number.isFinite(w.startTime) && Number.isFinite(w.endTime) && w.endTime >= w.startTime && w.startTime >= 0;

/** Legacy speech assets only stored cue-level captions; spread each cue's time evenly over its characters. */
export function wordsFromCaptions(captions: Caption[]): TimedWord[] {
  return captions.flatMap(c => {
    const chars = Array.from(c.text);
    const step = (c.end - c.start) / Math.max(1, chars.length);
    return chars.map((word, i) => ({ word, startTime: c.start + i * step, endTime: c.start + (i + 1) * step }));
  });
}

/** One entry per spoken (non-punctuation) character, carrying the time span of the word it came from. */
function charTimes(words: TimedWord[]) {
  const out: { start: number; end: number }[] = [];
  for (const w of words.filter(valid)) {
    const n = plain(w.word).length;
    const step = (w.endTime - w.startTime) / Math.max(1, n);
    for (let i = 0; i < n; i++) out.push({ start: w.startTime + i * step, end: w.startTime + (i + 1) * step });
  }
  return out;
}

export type ShotTiming = { id: number; start: number; end: number };

/**
 * Maps each shot's narration onto speech timestamps by character position.
 * TTS may normalise text (numbers, symbols), so positions are scaled proportionally; when the
 * spoken text matches the narration this is exact. Cuts land slightly before the first word of a
 * shot, inside the pause after the previous sentence.
 */
export function alignShots(shots: Pick<Shot, "id" | "narration">[], words: TimedWord[], totalSeconds: number): ShotTiming[] {
  if (!shots.length) return [];
  const chars = charTimes(words);
  const lengths = shots.map(s => plain(s.narration).length);
  const totalChars = lengths.reduce((a, b) => a + b, 0);
  if (!chars.length || !totalChars) {
    const each = totalSeconds / shots.length;
    return shots.map((s, i) => ({ id: s.id, start: i * each, end: (i + 1) * each }));
  }
  const scale = chars.length / totalChars;
  const starts: number[] = [0];
  let cumulative = 0;
  for (let i = 1; i < shots.length; i++) {
    cumulative += lengths[i - 1];
    const index = Math.min(chars.length - 1, Math.round(cumulative * scale));
    const first = chars[index], previousEnd = index > 0 ? chars[index - 1].end : 0;
    starts.push(Math.max(previousEnd, first.start - 0.12, starts[i - 1] + 0.3));
  }
  return shots.map((s, i) => ({ id: s.id, start: starts[i], end: i + 1 < shots.length ? starts[i + 1] : Math.max(totalSeconds, starts[i] + 0.3) }));
}

/**
 * Time ranges of narration spans given as plain-character offsets into the whole narration, scaled the
 * same way as alignShots so TTS text normalisation does not shift them.
 */
export function spanTimes(words: TimedWord[], totalChars: number, spans: { from: number; to: number }[]) {
  const chars = charTimes(words);
  if (!chars.length || !totalChars) return spans.map(() => null);
  const scale = chars.length / totalChars, at = (k: number) => chars[Math.max(0, Math.min(chars.length - 1, k))];
  return spans.map(({ from, to }) => to > from ? { start: at(Math.round(from * scale)).start, end: at(Math.round(to * scale) - 1).end } : null);
}

export type CaptionWord = { text: string; start: number; end: number; highlight: boolean; keywordStart?: boolean };
export type KineticCaption = { start: number; end: number; words: CaptionWord[] };

/**
 * Groups words into short single-thought lines for kinetic captions. Punctuation is used to break
 * lines and then hidden, as in typical short-video subtitles.
 */
export function kineticCaptions(words: TimedWord[], keywords: string[], maxChars = 14): KineticCaption[] {
  const cues: KineticCaption[] = [];
  let current: KineticCaption | null = null;
  const length = (c: KineticCaption) => c.words.reduce((n, w) => n + Array.from(w.text).length, 0);
  for (const w of words.filter(valid)) {
    const text = w.word.replace(/[\s\p{P}\p{S}]/gu, "");
    const breaks = /[\p{P}]\s*$/u.test(w.word);
    if (current && (length(current) + Array.from(text).length > maxChars || w.startTime - current.end > 0.6)) { cues.push(current); current = null; }
    if (text) {
      current ??= { start: w.startTime, end: w.endTime, words: [] };
      current.words.push({ text, start: w.startTime, end: w.endTime, highlight: false });
      current.end = w.endTime;
    }
    if (breaks && current && length(current) >= 4) { cues.push(current); current = null; }
  }
  if (current) cues.push(current);
  // Hold each cue until the next begins (up to a short gap) so lines do not flicker between words.
  for (let i = 0; i < cues.length; i++) cues[i].end = Math.min(i + 1 < cues.length ? cues[i + 1].start : cues[i].end + 0.5, cues[i].end + 0.5);
  const sorted = [...new Set(keywords.filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const cue of cues) markKeywords(cue.words, sorted);
  return cues;
}

/** Highlights every word that overlaps a keyword occurrence inside the cue text. */
function markKeywords(words: CaptionWord[], keywords: string[]) {
  const text = words.map(w => w.text).join("");
  const owner: number[] = [];
  words.forEach((w, i) => Array.from(w.text).forEach(() => owner.push(i)));
  const chars = Array.from(text);
  for (const keyword of keywords) {
    const key = Array.from(keyword.replace(/[\s\p{P}\p{S}]/gu, ""));
    if (!key.length) continue;
    for (let i = 0; i + key.length <= chars.length; i++) {
      if (!key.every((c, j) => chars[i + j] === c)) continue;
      const matched = words.slice(owner[i], owner[i + key.length - 1] + 1);
      if (!matched.some(word => word.highlight)) matched[0].keywordStart = true;
      for (const word of matched) word.highlight = true;
    }
  }
}
