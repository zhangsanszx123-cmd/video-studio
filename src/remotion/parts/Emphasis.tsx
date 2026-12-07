import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { EmphasisCue } from "../../lib/final-props";
import { ensureCaptionFont } from "./fonts";
import { stroke } from "./shared";

/** One consistent, lighter editorial treatment for the warm narration pack. */
function lineStyle(line: number, size: number): CSSProperties {
  return { color: line === 0 ? "#FFFDF5" : "#FFD86B", ...stroke(size * .045, "#30271F"), textShadow: `0 ${size * .035}px ${size * .07}px rgba(0,0,0,.35)` };
}
const TOP = [32, 40, 26];

/** Big centred key sentences that punch in while they are spoken. */
export function Emphasis({ cues }: { cues: EmphasisCue[] }) {
  const fontFamily = ensureCaptionFont("sans");
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const cue = cues.find(c => t >= c.start && t < c.end);
  if (!cue) return null;
  const local = frame - Math.round(cue.start * fps), left = Math.round(cue.end * fps) - frame;
  const hit = spring({ frame: local, fps, config: { damping: 13, stiffness: 210, mass: .6 } });
  const longest = Math.max(1, ...cue.lines.map(l => Array.from(l).length));
  const size = Math.min(126 * Math.min(width, height) / 1080, width * .82 / longest);
  const vertical = height > width;
  return <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div style={{ position: "absolute", left: "5%", right: "5%", top: `${vertical ? 30 : TOP[cue.look % TOP.length]}%`, textAlign: "center", opacity: Math.min(interpolate(local, [0, 3], [0, 1], { extrapolateRight: "clamp" }), interpolate(left, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })), transform: `translateY(-50%) scale(${interpolate(hit, [0, 1], [1.28, 1])})` }}>
      {cue.lines.map((line, i) => <div key={i} style={{ fontFamily, fontWeight: 700, fontSynthesis: "none", fontSize: size, lineHeight: 1.3, whiteSpace: "nowrap", letterSpacing: ".01em", ...lineStyle(i, size) }}>{line}</div>)}
    </div>
  </AbsoluteFill>;
}
