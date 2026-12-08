export const CHARS_PER_SECOND = 4.5;
/** `default` is the fallback for values that are missing (legacy projects and speech were voiced at 1.0x). */
export const SPEECH_SPEED = { min: 0.8, max: 1.5, step: 0.05, default: 1 } as const;
/** Speed preselected for newly created projects. */
export const NEW_PROJECT_SPEED = 1.1;
/** Clamps a user/stored speed to the supported range; anything invalid becomes 1.0x. */
export function normalizeSpeed(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return SPEECH_SPEED.default;
  return Math.round(Math.min(SPEECH_SPEED.max, Math.max(SPEECH_SPEED.min, n)) * 100) / 100;
}
export const charsPerSecond = (speed?: number) => CHARS_PER_SECOND * normalizeSpeed(speed ?? 1);
export type Check = { ok: boolean; label: string; tip: string };

const spoken = (text: string) => text.replace(/[\s\p{P}\p{S}]/gu, "").length;
const sentences = (text: string) => text.split(/(?<=[。！？!?；;\n])/).map(s => s.trim()).filter(Boolean);

/** Quick heuristics for short-video scripts; advice only, never blocks the user. */
export function checkScript(text: string, platform = "抖音", speed = 1) {
  const chars = spoken(text), seconds = chars / charsPerSecond(speed);
  const list = sentences(text), first = list[0] || "";
  const hookWords = /[？?！!]|\d|为什么|竟然|千万|别再|不是|而是|真相|秘密|其实|只要|一招|一条|没想到|后悔|99|90%|所有人|大多数/;
  const ctaWords = /关注|点赞|收藏|评论|转发|下期|你觉得|你会|留言|分享/;
  const long = list.filter(s => spoken(s) > 40).length;
  const [min, max] = platform === "B站" ? [30, 300] : [15, 90];
  const checks: Check[] = [
    { ok: !!first && spoken(first) <= 22 && hookWords.test(first), label: "开头有钩子", tip: "第一句控制在22字内，用反常识、提问、数字或冲突抓住前3秒。" },
    { ok: long === 0, label: long ? `${long} 句过长` : "句子长度合适", tip: "单句超过40字不利于字幕阅读，拆成两三句短句。" },
    { ok: ctaWords.test(text.slice(-60)), label: "结尾有行动引导", tip: "结尾加一句引导关注、评论或收藏，提升互动率。" },
    { ok: seconds >= min && seconds <= max, label: `预计 ${Math.round(seconds)} 秒`, tip: `${platform}建议 ${min}–${max} 秒，过短信息不足，过长影响完播率。` },
  ];
  return { chars, seconds, checks, score: checks.filter(c => c.ok).length };
}
