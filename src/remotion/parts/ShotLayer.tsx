import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { FinalShot } from "../../lib/final-props";
import { TRANSITION_FRAMES } from "../../lib/final-props";
import { resolveSrc } from "./shared";

const strength: Record<FinalShot["shotType"], number> = { 特写: 1, 近景: .9, 中景: .78, 全景: .66, 大远景: .55 };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const smooth = Easing.bezier(.33, 0, .2, 1);
const seeded = (shot: FinalShot, key: string) => random(`${key}-${shot.id}`);

type Camera = { scale: number; x: number; y: number; rotate: number; rotateY: number };

/**
 * Camera move for a still: a quick "speed ramp" move in the first frames, then a slow drift, plus
 * handheld breathing and keyword punch-ins. `f` is the local frame, `total` the layer's length.
 */
/** Narration-style Ken Burns: one slow, even move per shot, no spring, shake or punch-ins. */
function gentleCamera(shot: FinalShot, f: number, total: number, width: number, height: number): Camera {
  const d = Easing.inOut(Easing.sin)(interpolate(f, [0, Math.max(1, total - 1)], [0, 1], clamp));
  const cam: Camera = { scale: 1.1, x: 0, y: 0, rotate: 0, rotateY: 0 };
  switch (shot.motion) {
    case "pull": cam.scale = 1.13 - .09 * d; break;
    case "left": cam.x = (.5 - d) * width * .06; break;
    case "right": cam.x = (d - .5) * width * .06; break;
    case "up": cam.y = (.5 - d) * height * .05; break;
    default: cam.scale = 1.04 + .09 * d;
  }
  return cam;
}

function camera(shot: FinalShot, f: number, total: number, fps: number, width: number, height: number, intensity: number): Camera {
  const k = strength[shot.shotType], drift = smooth(interpolate(f, [0, Math.max(1, total - 1)], [0, 1], clamp));
  const ramp = spring({ frame: f, fps, config: { damping: 20, stiffness: 120, mass: .8 } }) * intensity;
  let scale = 1.1, x = 0, y = 0, rotate = 0, rotateY = 0;
  switch (shot.motion) {
    case "push": scale = 1.05 + .08 * k * ramp + .14 * k * drift; break;
    case "pull": scale = 1.34 - .1 * k * ramp - .14 * k * drift; break;
    case "left": scale = 1.2; x = (.5 - (.35 * ramp + .65 * drift)) * width * .13 * k; break;
    case "right": scale = 1.2; x = ((.35 * ramp + .65 * drift) - .5) * width * .13 * k; break;
    case "up": scale = 1.18 + .04 * drift; y = (.5 - (.3 * ramp + .7 * drift)) * height * .1 * k; break;
    case "orbit": scale = 1.18 + .06 * k * drift; rotateY = (-6 + 12 * drift) * k * Math.max(.5, intensity); rotate = (-1.5 + 3 * drift) * k; x = (.5 - drift) * width * .05; break;
    case "impact": {
      const hit = spring({ frame: f, fps, config: { damping: 14, stiffness: 200, mass: .6 } });
      scale = interpolate(hit, [0, 1], [1.55, 1.08]) + .12 * k * drift;
      if (f < 10) { x += (random(`sx${shot.id}-${f}`) - .5) * width * .03 * (1 - f / 10) * intensity; y += (random(`sy${shot.id}-${f}`) - .5) * height * .02 * (1 - f / 10) * intensity; }
      break;
    }
  }
  // The hook shot slams in so the very first frames already move.
  if (shot.from === 0) scale += .24 * intensity * (1 - spring({ frame: f, fps, config: { damping: 13, stiffness: 190, mass: .6 } }));
  // Keyword punch-ins: a short scale bump and shake on the beat of each highlighted word.
  let punch = 0;
  for (const a of shot.accents ?? []) {
    const d = f - a;
    if (d < 0 || d > 16) continue;
    punch = Math.max(punch, interpolate(d, [0, 3, 16], [0, 1, 0], { ...clamp, easing: Easing.out(Easing.quad) }));
    if (d < 5) { x += (random(`ax${shot.id}-${f}`) - .5) * width * .012 * (1 - d / 5) * intensity; y += (random(`ay${shot.id}-${f}`) - .5) * height * .008 * (1 - d / 5) * intensity; }
  }
  scale *= 1 + .055 * intensity * punch;
  // Handheld breathing: slow layered sines with per-shot phases, never perfectly still.
  const phase = seeded(shot, "hh") * Math.PI * 2;
  x += (Math.sin(f / 41 + phase) + .6 * Math.sin(f / 23 + phase * 2)) * width * .0035 * intensity;
  y += (Math.sin(f / 37 + phase * 3) + .6 * Math.sin(f / 29 + phase)) * height * .0025 * intensity;
  rotate += Math.sin(f / 53 + phase) * .25 * intensity;
  return { scale, x, y, rotate, rotateY };
}

type Layer = { opacity: number; scale: number; x: number; blur: number; trail: number; trailKind?: "side" | "zoom"; direction: 1 | -1 };
const still: Layer = { opacity: 1, scale: 1, x: 0, blur: 0, trail: 0, direction: 1 };

/** Entering effect over the first TRANSITION_FRAMES; the previous shot keeps playing (and exiting) underneath. */
function entrance(shot: FinalShot, f: number, width: number, intensity: number, frames: number, gentle: boolean): Layer {
  const p = interpolate(f, [0, frames], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  switch (shot.transition) {
    case "fade": return gentle ? { ...still, opacity: interpolate(f, [0, frames], [0, 1], clamp) } : { ...still, opacity: p, scale: 1.06 - .06 * p };
    case "zoom": return { ...still, opacity: interpolate(f, [0, 3], [0, 1], clamp), scale: 1.7 - .7 * p, blur: (1 - p) * 8, trail: 1 - p, trailKind: "zoom" };
    case "whip": return { ...still, x: (1 - p) * width, blur: (1 - p) * 4, trail: 1 - p, trailKind: "side", direction: 1 };
    case "flash": return { ...still, scale: 1.18 - .18 * p };
    case "glitch": return still;
    // Hard cuts get a tiny punch-in so they land with energy rather than just switching.
    default: return gentle ? still : { ...still, scale: 1 + .06 * intensity * (1 - interpolate(f, [0, 6], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) })) };
  }
}

/** Leaving effect while the next shot enters on top: whip pushes this shot out, zoom flies through it. */
function exit(shot: FinalShot, f: number, width: number, frames: number): Layer {
  if (!shot.exit || f < shot.duration) return still;
  const p = interpolate(f - shot.duration, [0, frames], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  switch (shot.exit) {
    case "whip": return { ...still, x: -p * width * .7, blur: p * 4, trail: p, trailKind: "side", direction: -1 };
    case "zoom": return { ...still, scale: 1 + .6 * p, blur: p * 8, trail: p, trailKind: "zoom" };
    case "flash": return { ...still, scale: 1 + .12 * p };
    default: return still;
  }
}

/** Ghost copies fake a directional or radial motion blur, much cheaper than a real blur pass. */
function Trail({ layer, children }: { layer: Layer; children: ReactNode }) {
  const { width } = useVideoConfig();
  if (layer.trail < .05 || !layer.trailKind) return null;
  return <>{[1, 2, 3].map(i => <AbsoluteFill key={i} style={{ opacity: .22 * layer.trail / i, transform: layer.trailKind === "side" ? `translateX(${-layer.direction * i * width * .035 * layer.trail}px)` : `scale(${1 + i * .045 * layer.trail})` }}>{children}</AbsoluteFill>)}</>;
}

export function ShotLayer({ shot, total, intensity = 1, gentle = false, transitionFrames = TRANSITION_FRAMES }: { shot: FinalShot; total: number; intensity?: number; gentle?: boolean; transitionFrames?: number }) {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const cam = gentle ? gentleCamera(shot, f, total, width, height) : camera(shot, f, total, fps, width, height, intensity);
  const enter = entrance(shot, f, width, intensity, transitionFrames, gentle), leave = exit(shot, f, width, transitionFrames);
  const glitching = shot.transition === "glitch" && f < 9;
  const vertical = height > width;
  // Zoom towards a per-shot focal point (upper third on vertical, where subjects sit), not always dead centre.
  const origin = `${50 + (seeded(shot, "fx") - .5) * 16}% ${vertical ? 38 + (seeded(shot, "fy") - .5) * 8 : 45 + (seeded(shot, "fy") - .5) * 10}%`;
  const image = shot.src
    ? <Img src={resolveSrc(shot.src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    : <AbsoluteFill style={{ background: `linear-gradient(${140 + shot.id * 37}deg, #2a1f3d, #14151c 60%, #3a1b2a)`, justifyContent: "center", alignItems: "center", color: "rgba(255,255,255,.35)", fontSize: width * .05, fontFamily: "sans-serif" }}>分镜 {shot.id} · 待生成图片</AbsoluteFill>;
  const blur = enter.blur + leave.blur;
  const frameStyle: CSSProperties = {
    opacity: enter.opacity * leave.opacity,
    transform: `translate(${enter.x + leave.x}px, 0) scale(${enter.scale * leave.scale})`,
    filter: `${blur ? `blur(${blur.toFixed(1)}px) ` : ""}${gentle ? "" : "contrast(1.06) saturate(1.12)"}` || undefined,
  };
  const camStyle: CSSProperties = { transformOrigin: origin, transform: `perspective(${width * 1.4}px) translate(${cam.x}px, ${cam.y}px) rotateY(${cam.rotateY}deg) rotate(${cam.rotate}deg) scale(${cam.scale})` };
  const moving = enter.trail > leave.trail ? enter : leave;
  if (!glitching) return <AbsoluteFill style={{ overflow: "hidden", ...frameStyle }}>
    <AbsoluteFill style={camStyle}>{image}</AbsoluteFill>
    <Trail layer={moving}><AbsoluteFill style={camStyle}>{image}</AbsoluteFill></Trail>
  </AbsoluteFill>;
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
