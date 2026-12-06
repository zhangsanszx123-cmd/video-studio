import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import type { FinalShot } from "../../lib/final-props";

/** Flash-white and glitch scanline accents that straddle cuts, so they sit above every shot layer. */
export function CutAccents({ shots }: { shots: FinalShot[] }) {
  const frame = useCurrentFrame();
  const flash = shots.find(s => s.transition === "flash" && frame >= s.from - 3 && frame < s.from + 10);
  const glitch = shots.find(s => s.transition === "glitch" && frame >= s.from && frame < s.from + 9);
  return <>
    {flash && <AbsoluteFill style={{ background: "#fff", opacity: interpolate(frame, [flash.from - 3, flash.from, flash.from + 10], [0, .95, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />}
    {glitch && <AbsoluteFill style={{ opacity: .35 * (1 - (frame - glitch.from) / 9), background: "repeating-linear-gradient(0deg, rgba(255,255,255,.25) 0 2px, transparent 2px 6px)", mixBlendMode: "overlay" }} />}
  </>;
}

let grainTile: string | undefined;
/** Deterministic 256px noise tile, generated once per page; far cheaper than a per-frame SVG turbulence filter. */
function grain() {
  if (grainTile || typeof document === "undefined") return grainTile;
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  const image = context.createImageData(256, 256);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) { seed = (seed * 16807) % 2147483647; const v = seed & 255; image.data[i] = image.data[i + 1] = image.data[i + 2] = v; image.data[i + 3] = 255; }
  context.putImageData(image, 0, 0);
  return grainTile = canvas.toDataURL("image/png");
}

/** Vignette, animated film grain and the top progress bar. */
export function Finish({ progressUntil, showProgress, texture = true }: { progressUntil: number; showProgress: boolean; texture?: boolean }) {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  const tile = texture ? grain() : undefined, step = Math.floor(frame / 2);
  return <AbsoluteFill style={{ pointerEvents: "none" }}>
    {texture && <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,.42) 100%)" }} />}
    {tile && <AbsoluteFill style={{ opacity: .06, mixBlendMode: "overlay", backgroundImage: `url(${tile})`, backgroundPosition: `${Math.floor(random(`gx${step}`) * 256)}px ${Math.floor(random(`gy${step}`) * 256)}px` }} />}
    {showProgress && frame < progressUntil && <div style={{ position: "absolute", top: 0, left: 0, height: Math.round(height * .004) + 4, width: `${Math.min(100, (frame / Math.max(1, progressUntil - 1)) * 100)}%`, background: "linear-gradient(90deg,#FF3D6E,#FFC93C)", boxShadow: "0 0 18px rgba(255,61,110,.8)" }} />}
  </AbsoluteFill>;
}
