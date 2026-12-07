/** Files are bundled locally; preview and offline render never fetch a font CDN. */
export const captionFonts = {
  sans: { label: "思源黑体", family: "YK Caption Sans", file: "SourceHanSansCN-VF.woff2", weight: "100 900" },
  serif: { label: "思源宋体", family: "YK Caption Serif", file: "SourceHanSerifCN-VF.woff2", weight: "100 900" },
  wenkai: { label: "霞鹜文楷", family: "YK Caption WenKai", file: "LXGWWenKai-Medium.ttf", weight: "100 900" },
  smiley: { label: "得意黑", family: "YK Caption Smiley", file: "SmileySans-Oblique.woff2", weight: "100 900" },
} as const;
export type CaptionFont = keyof typeof captionFonts;
export const DEFAULT_CAPTION_FONT: CaptionFont = "sans";
export function normalizeCaptionFont(value: unknown): CaptionFont {
  return typeof value === "string" && Object.hasOwn(captionFonts, value) ? value as CaptionFont : DEFAULT_CAPTION_FONT;
}
export function captionFontPath(value: unknown) {
  return `fonts/captions/${captionFonts[normalizeCaptionFont(value)].file}`;
}
