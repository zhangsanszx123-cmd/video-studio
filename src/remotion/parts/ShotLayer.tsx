import { AbsoluteFill, Easing, Img, interpolate, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { FinalShot } from "../../lib/final-props";
import { TRANSITION_FRAMES } from "../../lib/final-props";
import { resolveSrc } from "./shared";

const strength: Record<FinalShot["shotType"], number> = { 特写: 1, 近景: .9, 中景: .78, 全景: .66, 大远景: .55 };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(.45, 0, .25, 1);

/** Ken Burns camera move; `t` is 0→1 across the shot, `f` is the local frame. */
function camera(shot: FinalShot, f: number, t: number, fps: number, width: number, height: number) {
  const k = strength[shot.shotType], e = ease(t);
  let scale = 1.08, x = 0, y = 0, rotate = 0;
  switch (shot.motion) {
    case "push": scale = 1.06 + .2 * k * e; break;
    case "pull": scale = 1.28 * (1 + .02 * k) - .2 * k * e; break;
    case "left": scale = 1.16; x = (.5 - e) * width * .1 * k; break;
    case "right": scale = 1.16; x = (e - .5) * width * .1 * k; break;
    case "up": scale = 1.16; y = (.5 - e) * height * .08 * k; break;
    case "orbit": scale = 1.14 + .08 * k * e; rotate = (-2 + 4 * e) * k; x = (.5 - e) * width * .04; break;
    case "impact": {
      const hit = spring({ frame: f, fps, config: { damping: 14, stiffness: 180, mass: .6 } });
      scale = interpolate(hit, [0, 1], [1.5, 1.08]) + .1 * k * e;
      if (f < 9) { x += (random(`sx${shot.id}-${f}`) - .5) * width * .025 * (1 - f / 9); y += (random(`sy${shot.id}-${f}`) - .5) * height * .015 * (1 - f / 9); }
      break;
    }
  }
  return { scale, x, y, rotate };
}

/** Entering effect over the first TRANSITION_FRAMES; the previous shot keeps playing underneath. */
function entrance(shot: FinalShot, f: number, width: number) {
  const p = interpolate(f, [0, TRANSITION_FRAMES], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  switch (shot.transition) {
    case "fade": return { opacity: p, scale: 1, x: 0, blur: 0 };
    case "zoom": return { opacity: interpolate(f, [0, 3], [0, 1], clamp), scale: interpolate(p, [0, 1], [1.45, 1]), x: 0, blur: (1 - p) * 16 };
    case "whip": return { opacity: 1, scale: 1, x: (1 - p) * width, blur: (1 - p) * 28 };
    default: return { opacity: 1, scale: 1, x: 0, blur: 0 };
  }
}

export function ShotLayer({ shot, total }: { shot: FinalShot; total: number }) {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const cam = camera(shot, f, interpolate(f, [0, Math.max(1, total - 1)], [0, 1], clamp), fps, width, height);
  const enter = entrance(shot, f, width);
  const glitching = shot.transition === "glitch" && f < 9;
  const image = shot.src
    ? <Img src={resolveSrc(shot.src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    : <AbsoluteFill style={{ background: `linear-gradient(${140 + shot.id * 37}deg, #2a1f3d, #14151c 60%, #3a1b2a)`, justifyContent: "center", alignItems: "center", color: "rgba(255,255,255,.35)", fontSize: width * .05, fontFamily: "sans-serif" }}>分镜 {shot.id} · 待生成图片</AbsoluteFill>;
  const frameStyle = {
    opacity: enter.opacity,
    transform: `translate(${enter.x}px, 0) scale(${enter.scale})`,
    filter: `${enter.blur ? `blur(${enter.blur.toFixed(1)}px) ` : ""}contrast(1.06) saturate(1.12)`,
  };
  const camStyle = { transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.scale}) rotate(${cam.rotate}deg)` };
  if (!glitching) return <AbsoluteFill style={{ overflow: "hidden", ...frameStyle }}><AbsoluteFill style={camStyle}>{image}</AbsoluteFill></AbsoluteFill>;
  // Glitch: horizontal slices displaced by seeded noise, with colour-shifted ghost layers.
  const slices = 7;
  return <AbsoluteFill style={{ overflow: "hidden", ...frameStyle }}>
    {Array.from({ length: slices }, (_, i) => {
      const top = (i / slices) * 100, offset = (random(`g${shot.id}-${f}-${i}`) - .5) * width * .12 * (1 - f / 9);
      return <AbsoluteFill key={i} style={{ clipPath: `inset(${top}% 0 ${100 - top - 100 / slices}% 0)`, transform: `translateX(${offset}px)` }}>
        <AbsoluteFill style={camStyle}>{image}</AbsoluteFill>
      </AbsoluteFill>;
    })}
    <AbsoluteFill style={{ ...camStyle, mixBlendMode: "screen", opacity: .45, transform: `${camStyle.transform} translateX(${14 * (1 - f / 9)}px)`, filter: "sepia(1) saturate(6) hue-rotate(-50deg)" }}>{image}</AbsoluteFill>
    <AbsoluteFill style={{ ...camStyle, mixBlendMode: "screen", opacity: .45, transform: `${camStyle.transform} translateX(${-14 * (1 - f / 9)}px)`, filter: "sepia(1) saturate(6) hue-rotate(140deg)" }}>{image}</AbsoluteFill>
  </AbsoluteFill>;
}
