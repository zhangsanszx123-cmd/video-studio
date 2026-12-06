import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { EmphasisCue } from "../../lib/final-props";
import { ensureTitleFont, TITLE_FONT } from "./fonts";
import { stroke } from "./shared";

/** Rotating looks: white + yellow second line, orange on white outline, plain white on black outline. */
function lineStyle(look: number, line: number, size: number): CSSProperties {
  const shadow = `0 ${size * .05}px ${size * .13}px rgba(0,0,0,.5)`;
  if (look === 1) return { color: "#F4611E", ...stroke(size * .11, "#fff"), textShadow: shadow };
  if (look === 0 && line === 1) return { color: "#FFE100", ...stroke(size * .09, "#111"), textShadow: shadow };
  return { color: "#fff", ...stroke(size * .09, "#111"), textShadow: shadow };
}
const TOP = [32, 40, 26];

/** Big centred key sentences that punch in while they are spoken. */
export function Emphasis({ cues }: { cues: EmphasisCue[] }) {
  ensureTitleFont();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const cue = cues.find(c => t >= c.start && t < c.end);
  if (!cue) return null;
  const local = frame - Math.round(cue.start * fps), left = Math.round(cue.end * fps) - frame;
  const hit = spring({ frame: local, fps, config: { damping: 13, stiffness: 210, mass: .6 } });
  const longest = Math.max(1, ...cue.lines.map(l => Array.from(l).length));
  const size = Math.min(140 * Math.min(width, height) / 1080, width * .9 / longest);
  const vertical = height > width;
  return <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div style={{ position: "absolute", left: "5%", right: "5%", top: `${vertical ? 30 : TOP[cue.look % TOP.length]}%`, textAlign: "center", opacity: Math.min(interpolate(local, [0, 3], [0, 1], { extrapolateRight: "clamp" }), interpolate(left, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })), transform: `translateY(-50%) scale(${interpolate(hit, [0, 1], [1.28, 1])})` }}>
      {cue.lines.map((line, i) => <div key={i} style={{ fontFamily: TITLE_FONT, fontWeight: 800, fontSize: size, lineHeight: 1.22, whiteSpace: "nowrap", letterSpacing: ".02em", ...lineStyle(cue.look, i, size) }}>{line}</div>)}
    </div>
  </AbsoluteFill>;
}
