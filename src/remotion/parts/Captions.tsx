import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionStyle } from "../../lib/contracts";
import type { KineticCaption } from "../../lib/timeline";
import { stroke } from "./shared";
import type { CaptionFont } from "../../lib/caption-fonts";
import { ensureCaptionFont } from "./fonts";

type Look = { line: CSSProperties; word: CSSProperties; highlight: CSSProperties; box?: CSSProperties };
function look(style: CaptionStyle, size: number): Look {
  switch (style) {
    case "variety": return {
      line: { fontWeight: 900, color: "#FFF35C", ...stroke(size * .2, "#1a0b2e"), textShadow: `0 ${size * .08}px 0 #FF2D55` },
      word: {}, highlight: { color: "#fff", ...stroke(size * .2, "#FF2D55"), textShadow: "none", fontSize: "1.18em" },
    };
    case "minimal": return {
      line: { fontWeight: 700, color: "#fff", textShadow: "0 4px 24px rgba(0,0,0,.75), 0 2px 4px rgba(0,0,0,.6)" },
      word: {}, highlight: { color: "#7CF5FF" },
    };
    case "cinema": return {
      line: { fontWeight: 500, color: "#f4f1ea", letterSpacing: ".08em", fontSize: size * .72, textShadow: "0 2px 6px rgba(0,0,0,.8)" },
      word: {}, highlight: { color: "#F5C76B" },
      box: { background: "rgba(0,0,0,.5)", padding: `${size * .18}px ${size * .45}px`, borderRadius: size * .12 },
    };
    case "comic": return {
      line: { fontWeight: 800, color: "#fff", ...stroke(size * .13, "#000"), textShadow: `0 ${size * .04}px ${size * .08}px rgba(0,0,0,.45)` },
      word: {}, highlight: { color: "#FFE100", fontSize: "1.15em" },
    };
    case "soft": return {
      line: { fontWeight: 700, color: "#fff", textShadow: `0 ${size * .04}px ${size * .14}px rgba(0,0,0,.85), 0 0 ${size * .05}px rgba(0,0,0,.7)` },
      word: {}, highlight: {},
    };
    default: return {
      line: { fontWeight: 900, color: "#fff", ...stroke(size * .16, "#000"), textShadow: `0 ${size * .06}px ${size * .12}px rgba(0,0,0,.55)` },
      word: {}, highlight: { color: "#FFE600", fontSize: "1.14em" },
    };
  }
}

export function Captions({ captions, style, size, position, animated = true, font }: { captions: KineticCaption[]; style: CaptionStyle; size: number; position: number; animated?: boolean; font?: CaptionFont }) {
  const fontFamily = ensureCaptionFont(font);
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const cue = captions.find(c => t >= c.start && t < c.end);
  if (!cue) return null;
  // Scale with output width so 16:9 and 9:16 captions read at the same visual weight.
  const px = size * (width / 1080) * (width > height ? .72 : 1);
  const l = look(style, px);
  const local = frame - Math.round(cue.start * fps);
  // Narration styles show each line plainly, as subtitles, without the pop or per-word bounce.
  const pop = animated ? spring({ frame: local, fps, config: { damping: 12, stiffness: 220, mass: .5 } }) : 1;
  return <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div style={{ position: "absolute", left: "6%", right: "6%", top: `${position}%`, transform: `translateY(-50%) translateY(${(1 - pop) * px * .4}px) scale(${interpolate(pop, [0, 1], [.82, 1])})`, opacity: animated ? interpolate(local, [0, 2], [0, 1], { extrapolateRight: "clamp" }) : 1, display: "flex", justifyContent: "center" }}>
      <div style={{ fontFamily, fontSize: px, lineHeight: 1.3, textAlign: "center", ...l.line, ...l.box }}>
        {cue.words.map((w, i) => {
          const active = animated && t >= w.start && t < w.end;
          const bump = active ? spring({ frame: frame - Math.round(w.start * fps), fps, config: { damping: 10, stiffness: 300, mass: .4 } }) : 0;
          return <span key={i} style={{ display: "inline-block", transform: `scale(${1 + (w.highlight ? .1 : .05) * Math.sin(bump * Math.PI)})`, ...l.word, ...(w.highlight ? l.highlight : {}) }}>{w.text}</span>;
        })}
      </div>
    </div>
  </AbsoluteFill>;
}
