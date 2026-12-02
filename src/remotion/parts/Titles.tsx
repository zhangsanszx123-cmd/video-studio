import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { HOOK_SECONDS } from "../../lib/final-props";
import { FONT, stroke } from "./shared";

/** Breaks a short Chinese line into at most two balanced lines. */
export function balance(text: string, perLine: number) {
  const chars = Array.from(text);
  if (chars.length <= perLine) return [text];
  const half = Math.ceil(chars.length / 2);
  return [chars.slice(0, half).join(""), chars.slice(half).join("")];
}

/** Big punch-in hook for the first seconds, then a persistent title strip at the top. */
export function HookAndTitle({ hook, title, endAt }: { hook: string; title: string; endAt: number }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const vertical = height > width;
  const hookEnd = Math.round(HOOK_SECONDS * fps);
  const unit = width / 1080 * (vertical ? 1 : .62);
  const out = [];
  if (hook && frame < hookEnd + 8) {
    const hit = spring({ frame, fps, config: { damping: 11, stiffness: 160, mass: .7 } });
    const leave = interpolate(frame, [hookEnd - 4, hookEnd + 6], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const lines = balance(hook, vertical ? 7 : 12);
    const longest = Math.max(...lines.map(l => Array.from(l).length));
    // Fit the widest line into ~80% of the frame even at the start of the punch-in.
    const size = Math.min(128 * unit, width * .8 / longest);
    out.push(<AbsoluteFill key="hook" style={{ justifyContent: "center", alignItems: "center", opacity: leave }}>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse at 50% ${vertical ? 36 : 45}%, rgba(0,0,0,.55), rgba(0,0,0,0) 62%)`, opacity: interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" }) }} />
      <div style={{ position: "absolute", top: vertical ? "30%" : "34%", left: "5%", right: "5%", textAlign: "center", transform: `scale(${interpolate(hit, [0, 1], [1.25, 1])}) rotate(${interpolate(hit, [0, 1], [-6, -2])}deg)`, transformOrigin: "50% 50%" }}>
        {lines.map((line, i) => <div key={i} style={{ fontFamily: FONT, fontWeight: 900, fontSize: size, lineHeight: 1.18, color: i === 0 ? "#FFE14D" : "#fff", ...stroke(size * .14, "#111"), textShadow: `0 ${size * .08}px 0 #FF3D6E, 0 ${size * .14}px ${size * .3}px rgba(0,0,0,.6)` }}>{line}</div>)}
      </div>
    </AbsoluteFill>);
  }
  const label = title || hook;
  if (label && frame >= hookEnd - 2 && frame < endAt) {
    const enter = spring({ frame: frame - (hook ? hookEnd - 2 : 0), fps, config: { damping: 16, stiffness: 140 } });
    const size = 50 * unit;
    out.push(<div key="title" style={{ position: "absolute", top: vertical ? "6.2%" : "5%", left: 0, right: 0, display: "flex", justifyContent: "center", opacity: enter, transform: `translateY(${(1 - enter) * -40}px)` }}>
      <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: size, color: "#fff", padding: `${size * .28}px ${size * .7}px`, borderRadius: size, background: "linear-gradient(90deg, rgba(255,61,110,.92), rgba(140,82,255,.92))", boxShadow: "0 10px 40px rgba(0,0,0,.35)", maxWidth: "86%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
    </div>);
  }
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{out}</AbsoluteFill>;
}

export function EndCard({ text, from }: { text: string; from: number }) {
  const frame = useCurrentFrame() - from;
  const { fps, width, height } = useVideoConfig();
  if (frame < 0) return null;
  const unit = width / 1080 * (height > width ? 1 : .62);
  const pop = spring({ frame: frame - 4, fps, config: { damping: 12, stiffness: 150 } });
  const pulse = 1 + .06 * Math.sin(frame / fps * Math.PI * 3);
  const size = 112 * unit;
  return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", gap: 60 * unit }}>
    <AbsoluteFill style={{ backdropFilter: `blur(${interpolate(frame, [0, 10], [0, 26], { extrapolateRight: "clamp" })}px)`, background: `rgba(8,8,14,${interpolate(frame, [0, 10], [0, .62], { extrapolateRight: "clamp" })})` }} />
    <div style={{ position: "relative", textAlign: "center", transform: `scale(${interpolate(pop, [0, 1], [.6, 1])})`, opacity: pop }}>
      {balance(text, 8).map((line, i) => <div key={i} style={{ fontFamily: FONT, fontWeight: 900, fontSize: size, lineHeight: 1.2, color: "#fff", ...stroke(size * .1, "#111"), textShadow: `0 ${size * .07}px 0 #8C52FF` }}>{line}</div>)}
    </div>
    <div style={{ position: "relative", opacity: interpolate(frame, [12, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), transform: `scale(${pulse})`, fontFamily: FONT, fontWeight: 800, fontSize: 52 * unit, color: "#fff", padding: `${22 * unit}px ${64 * unit}px`, borderRadius: 999, background: "linear-gradient(90deg,#FF3D6E,#FF8A3D)", boxShadow: "0 14px 50px rgba(255,61,110,.5)" }}>＋ 关注 · 下期更精彩</div>
  </AbsoluteFill>;
}
