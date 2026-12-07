import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { captionFonts, captionFontPath, normalizeCaptionFont } from "../../lib/caption-fonts";
import { FONT } from "./shared";

/**
 * The narration styles' title font, bundled as a file so the browser preview and the headless render
 * use the same typeface instead of each platform's system font. Falls back to the system stack when
 * the font cannot be loaded, so a missing file never blocks rendering.
 */
export const TITLE_FONT = `"YK Title", ${FONT}`;
const FONT_SRC = "fonts/SourceHanSansCN-Heavy.otf";

let loaded = false;
export function ensureTitleFont() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("load YK Title font", { timeoutInMilliseconds: 15000 });
  // The file only ships the Heavy face; claiming every weight stops the browser from faux-bolding it.
  const face = new FontFace("YK Title", `url(${staticFile(FONT_SRC)})`, { weight: "100 900" });
  face.load()
    .then(() => document.fonts.add(face))
    .catch(() => {})
    .finally(() => continueRender(handle));
}

const captionLoads = new Set<string>();
/** Block captured frames until the chosen local font is ready; never export a silent fallback. */
export function ensureCaptionFont(value: unknown) {
  const font = normalizeCaptionFont(value), definition = captionFonts[font];
  if (typeof document === "undefined") return definition.family;
  const src = staticFile(captionFontPath(font));
  if (!captionLoads.has(src)) {
    captionLoads.add(src);
    const handle = delayRender(`load caption font: ${font}`, { timeoutInMilliseconds: 60000 });
    const face = new FontFace(definition.family, `url("${src}")`, { weight: definition.weight });
    face.load().then(() => { document.fonts.add(face); continueRender(handle); })
      .catch(() => { captionLoads.delete(src); cancelRender(new Error(`字幕字体加载失败：${definition.label}`)); });
  }
  return definition.family;
}
