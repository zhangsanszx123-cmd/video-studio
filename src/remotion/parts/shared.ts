import { staticFile } from "remotion";

/** Render jobs pass "static:<file>" for assets copied into the job's publicDir; previews pass plain URLs. */
export function resolveSrc(src: string) { return src.startsWith("static:") ? staticFile(src.slice(7)) : src; }

export const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Source Han Sans SC", "SimHei", sans-serif';

/** Stroke drawn behind the fill so thick outlines don't eat into Chinese glyphs. */
export function stroke(width: number, color: string) {
  return { WebkitTextStroke: `${width}px ${color}`, paintOrder: "stroke fill" } as const;
}
