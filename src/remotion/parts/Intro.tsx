import type { CSSProperties } from "react";
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { splitTitle } from "../../lib/final-props";
import { ensureCaptionFont, ensureTitleFont, TITLE_FONT } from "./fonts";
import { FONT, resolveSrc, stroke } from "./shared";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Frames: black → band slides in → band holds → band opens to full frame under a white flash. */
const SLIDE = [2, 12], OPEN = [33, 41], FLASH = [32, 37, 48], END = 49;
const BAND = 25;

export const hookLooks = {
  red: { color: "#E8141C", outline: "#fff" },
  white: { color: "#fff", outline: "#E62638" },
} as const;

function Hook({ text, look, size, slide, blur }: { text: string; look: keyof typeof hookLooks; size: number; slide: number; blur: number }) {
  const { color, outline } = hookLooks[look];
  const comic = look === "red";
  const lines = splitTitle(text, comic ? 14 : 8);
  const fontFamily = comic ? ensureCaptionFont("sans") : TITLE_FONT;
  if (comic) return <AbsoluteFill style={{ transform: `translateX(${slide}px)`, filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined }}>
    <div style={{ position: "absolute", left: "5%", right: "5%", top: "38%", transform: "translateY(-50%)", textAlign: "center", fontFamily, fontWeight: 700, fontSynthesis: "none", fontSize: size, lineHeight: 1.2, color: "#FFFDF5", ...stroke(size * .035, "#191B20"), textShadow: `0 ${size * .035}px ${size * .08}px rgba(0,0,0,.45)` }}>{lines.map((line, i) => <div key={i} style={{ whiteSpace: "nowrap" }}>{line}</div>)}</div>
  </AbsoluteFill>;
  return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", transform: `translateX(${slide}px)`, filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined }}>
    <div style={{ textAlign: "center" }}>
      {lines.map((line, i) => <div key={i} style={{ fontFamily: TITLE_FONT, fontWeight: 800, fontSize: size, lineHeight: 1.18, color, ...stroke(size * .09, outline), textShadow: `0 ${size * .05}px ${size * .12}px rgba(0,0,0,.5)`, letterSpacing: ".02em", whiteSpace: "nowrap" }}>{line}</div>)}
    </div>
  </AbsoluteFill>;
}

/**
 * Opening of the narration styles: the first image slides into a horizontal band over a dimmed, blurred
 * copy of itself, then opens to full frame under a white flash; the hook title stays for `seconds`.
 */
export function Intro({ src, hook, look, seconds }: { src: string; hook: string; look: keyof typeof hookLooks; seconds: number }) {
  ensureTitleFont();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const hookEnd = Math.round(seconds * fps);
  if (frame >= Math.max(END, hookEnd + 8)) return null;
  const p = interpolate(frame, SLIDE, [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const slide = (1 - p) * width * .6, blur = (1 - p) * 16;
  const inset = interpolate(frame, OPEN, [BAND, 0], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const image = (style: CSSProperties) => src ? <Img src={resolveSrc(src)} style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} /> : <AbsoluteFill style={{ background: "#1b1b22", ...style }} />;
  const lines = splitTitle(hook, look === "red" ? 14 : 8), longest = Math.max(1, ...lines.map(l => Array.from(l).length));
  const size = look === "red"
    ? Math.min(124 * Math.min(width, height) / 1080, width * .86 / longest)
    : Math.min(150 * Math.min(width, height) / 1080, width * .84 / longest);
  const hookOpacity = interpolate(frame, [hookEnd - 6, hookEnd + 4], [1, 0], clamp);
  return <AbsoluteFill style={{ pointerEvents: "none" }}>
    {frame < END && <>
      <AbsoluteFill style={{ background: "#000" }} />
      <AbsoluteFill style={{ opacity: interpolate(frame, [4, 14], [0, 1], clamp), transform: "scale(1.08)" }}>{image({ filter: "blur(18px) brightness(.45)" })}</AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `inset(${inset}% 0 ${inset}% 0)` }}>
        <AbsoluteFill style={{ transform: `translateX(${slide}px)`, filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined }}>{image({})}</AbsoluteFill>
        {/* Ghost copies fake the horizontal motion blur of the slide-in. */}
        {p < .95 && [1, 2].map(i => <AbsoluteFill key={i} style={{ opacity: .3 / i, transform: `translateX(${slide + i * width * .05 * (1 - p)}px)` }}>{image({})}</AbsoluteFill>)}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: interpolate(frame, FLASH, [0, .9, 0], clamp) }} />
    </>}
    {hook && frame >= SLIDE[0] && hookOpacity > 0 && <AbsoluteFill style={{ opacity: hookOpacity }}><Hook text={hook} look={look} size={size} slide={slide} blur={blur} /></AbsoluteFill>}
  </AbsoluteFill>;
}

export function Watermark({ text, side }: { text: string; side: "left" | "right" }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 1080;
  const style: CSSProperties = side === "left"
    ? { left: 40 * unit, top: 26 * unit, color: "rgba(205,205,205,.86)", fontSize: 60 * unit, fontWeight: 500 }
    : { right: 34 * unit, top: 30 * unit, color: "rgba(255,255,255,.58)", fontSize: 54 * unit, fontWeight: 500 };
  return <div style={{ position: "absolute", fontFamily: FONT, lineHeight: 1.3, whiteSpace: "nowrap", textShadow: "0 1px 3px rgba(0,0,0,.35)", ...style }}>{text}</div>;
}
