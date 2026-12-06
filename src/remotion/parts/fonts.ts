import { continueRender, delayRender, staticFile } from "remotion";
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
