import { setTimeout as delay } from "node:timers/promises";
import type { Locator, Page } from "playwright-core";
import type { CoverAspect } from "./cover-prompt";
import { dismissDouyinTopicSuggestions, isDouyinEditor } from "./douyin-browser";

export type DouyinCovers = Partial<Record<CoverAspect, string>>;
export const douyinCoverRatios = ["3:4", "4:3"] as const;

const editors = '.dy-creator-content-modal-content';
const uploadInput = '[class*="selectArea"] input.semi-upload-hidden-input[type="file"][accept*="image/"]';
const labels = { "3:4": "竖封面", "4:3": "横封面" } as const;
const previewLabel = (ratio: CoverAspect) => new RegExp(`${labels[ratio]}预览\\s*[（(]\\s*${ratio}\\s*[）)]`);

function coverSlot(page: Page, ratio: CoverAspect) {
  const label = new RegExp(`^${labels[ratio]}\\s*${ratio}$`);
  return page.locator('[class*="coverControl"]').filter({
    has: page.locator('[class*="cover-tip"]').filter({ hasText: label }),
    visible: true,
  });
}

async function previewFrame(editor: Locator) {
  // The main editor has overlapping Fabric canvases and an active video frame.
  // The phone preview reflects the selected cover without those changing layers.
  const phone = editor.locator('[class*="previewphone-"]').filter({ visible: true });
  if (await phone.count() === 1) return phone.screenshot({ timeout: 5_000 });
  const canvases = editor.locator("canvas").filter({ visible: true });
  const index = await canvases.evaluateAll(elements => {
    const areas = elements.map(element => element.clientWidth * element.clientHeight);
    return areas.indexOf(Math.max(...areas));
  });
  if (index < 0) throw new Error("Cover preview is unavailable");
  return canvases.nth(index).screenshot({ timeout: 5_000 });
}

async function attachCover(page: Page, editor: Locator, ratio: CoverAspect, file: string) {
  await editor.getByText(previewLabel(ratio)).waitFor({ state: "visible", timeout: 10_000 });
  const original = await previewFrame(editor);
  const input = await editor.locator(uploadInput).elementHandle({ timeout: 8_000 });
  try {
    if (!isDouyinEditor(page.url())) throw new Error("Creator cover editor is unavailable");
    await input.setInputFiles(file);
  } finally {
    await input.dispose().catch(() => {});
  }

  const busy = editor.getByText(/^(?:正在上传|上传中|正在处理)(?:\s*[\d%…]+)?$/).filter({ visible: true });
  const failed = editor.getByText(/^(?:封面)?(?:上传失败|上传图片失败)$/).filter({ visible: true });
  const deadline = Date.now() + 25_000;
  let previous: Buffer | undefined;
  while (Date.now() < deadline) {
    await delay(650);
    if (await failed.count()) throw new Error("Cover upload failed");
    if (await busy.count()) { previous = undefined; continue; }
    const current = await previewFrame(editor);
    if (previous?.equals(current) && !current.equals(original)) return;
    previous = current;
  }
  throw new Error("Cover preview did not update");
}

export async function fillDouyinCovers(page: Page, covers: DouyinCovers) {
  await dismissDouyinTopicSuggestions(page);
  const editor = page.locator(editors).filter({ visible: true });
  await page.getByText("重新上传", { exact: true }).filter({ visible: true }).waitFor({ state: "visible", timeout: 180_000 });
  const original = new Map<CoverAspect, string>();
  for (const ratio of douyinCoverRatios.filter(ratio => covers[ratio])) {
    const slot = coverSlot(page, ratio);
    await slot.waitFor({ state: "visible", timeout: 20_000 });
    original.set(ratio, await slot.evaluate(node => node.querySelector("img")?.getAttribute("src") ?? ""));
  }
  const pending = [...original.keys()];
  if (await editor.count() && pending.length) {
    const portraitOpen = await editor.getByText(previewLabel("3:4")).isVisible();
    const current = portraitOpen ? "3:4" : "4:3";
    const index = pending.indexOf(current);
    if (index < 0) throw new Error("The open cover does not match the project covers");
    pending.splice(index, 1);
    pending.unshift(current);
  }
  while (pending.length) {
    const ratio = pending.shift()!;
    if (!isDouyinEditor(page.url())) throw new Error("Creator cover editor is unavailable");
    if (!await editor.count()) {
      const slot = coverSlot(page, ratio);
      const picker = slot.getByText("选择封面", { exact: true });
      if (await picker.isVisible()) await picker.click({ timeout: 15_000 });
      else await slot.locator(':scope > [class*="cover-"]:not([class*="cover-tip"])').first().click({ timeout: 15_000 });
    }
    await editor.waitFor({ state: "visible", timeout: 10_000 });
    await attachCover(page, editor, ratio, covers[ratio]!);

    const next = editor.getByRole("button", { name: "设置横封面", exact: true }).filter({ visible: true });
    if (ratio === "3:4" && pending[0] === "4:3" && await next.count() === 1) {
      await next.click();
      await attachCover(page, editor, "4:3", covers["4:3"]!);
      pending.shift();
    }
    await editor.getByRole("button", { name: "完成", exact: true }).click();
    await editor.waitFor({ state: "hidden", timeout: 15_000 });
  }

  // Confirm that each requested slot now has a saved, loaded thumbnail.
  for (const [ratio, before] of original) {
    await page.waitForFunction(({ label, before }) => [...document.querySelectorAll('[class*="coverControl"]')].some(slot => {
      const tip = slot.querySelector('[class*="cover-tip"]')?.textContent?.replace(/\s+/g, "");
      const image = slot.querySelector("img");
      const src = image?.getAttribute("src");
      return tip === label && !slot.textContent?.includes("选择封面") && Boolean(src && src !== before && image?.naturalWidth);
    }), { label: `${labels[ratio]}${ratio}`, before }, { timeout: 20_000 });
  }
}
