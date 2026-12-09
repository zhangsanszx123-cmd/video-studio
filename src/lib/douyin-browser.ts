import type { Page } from "playwright-core";

const origin = "https://creator.douyin.com";
export const douyinUploadUrl = `${origin}/creator-micro/content/upload`;
const douyinHomePath = "/creator-micro/home";

// Scope file inputs and editors to the creator center's video workflow.
export function isDouyinEditor(url: string) {
  const { origin: actual, pathname } = new URL(url);
  return actual === origin && /^\/creator-micro\/content\/(?:upload|publish|post\/video)\/?$/.test(pathname);
}

const videoInput = 'input[type="file"][accept*="video"], input[type="file"][accept*=".mp4" i]';
const titleField = 'input[placeholder*="作品标题"], textarea[placeholder*="作品标题"]';
const descriptionField = [
  '[contenteditable="true"][data-placeholder*="作品描述"]',
  '[contenteditable="true"][data-placeholder*="作品简介"]',
  'textarea[placeholder*="作品描述"]', 'textarea[placeholder*="作品简介"]',
].join(', ');

export async function attachDouyinVideo(page: Page, file: string, onUpload: () => void) {
  const video = page.locator(videoInput);
  const homeEntry = page.getByRole("button", { name: /^发布视频(?:\s|$)/ }).filter({ visible: true });
  // After QR login Douyin may land on the creator home instead of returning to upload.
  await video.or(homeEntry).first().waitFor({ state: "attached", timeout: 180_000 });
  const current = new URL(page.url());
  if (current.origin === origin && current.pathname.replace(/\/$/, "") === douyinHomePath) {
    await page.goto(douyinUploadUrl, { waitUntil: "domcontentloaded", timeout: 25_000 });
  }
  const input = await video.elementHandle({ timeout: 25_000 });
  try {
    // Keep the handle bound to this document if the browser navigates before selection.
    if (!isDouyinEditor(page.url())) throw new Error("Creator upload page is unavailable");
    onUpload();
    await input.setInputFiles(file);
  } finally {
    await input.dispose().catch(() => {});
  }
}

export async function fillDouyinCopy(page: Page, copy: { title: string; description: string; hashtags: string[] }) {
  const editor = page.locator(descriptionField).filter({ visible: true });
  await editor.waitFor({ state: "visible", timeout: 60_000 });
  if (!isDouyinEditor(page.url())) throw new Error("Creator editor is unavailable");

  const title = page.locator(titleField).filter({ visible: true });
  const separateTitle = await title.count() === 1;
  if (separateTitle && !await title.inputValue()) await title.fill(copy.title);
  const existing = await editor.evaluate(node => node instanceof HTMLTextAreaElement ? node.value : node.textContent);
  // Douyin's empty contenteditable can contain an invisible caret placeholder.
  if (!existing?.replace(/[\s\u200B\uFEFF]/g, "")) {
    const tags = copy.hashtags.map(tag => `#${tag}`).join(" ");
    const description = [separateTitle ? "" : copy.title, copy.description, tags].filter(Boolean).join("\n");
    if (description) await editor.fill(description);
  }
}

export async function dismissDouyinTopicSuggestions(page: Page) {
  if (!isDouyinEditor(page.url())) throw new Error("Creator editor is unavailable");
  const editor = page.locator(descriptionField).filter({ visible: true });
  if (await editor.count() === 1 && await editor.evaluate(node => node.contains(document.activeElement))) {
    await page.keyboard.press("Escape");
    await editor.evaluate(node => {
      const focused = document.activeElement;
      if (node.contains(focused) && focused instanceof HTMLElement) focused.blur();
    });
  }
  const suggestions = page.locator('[class*="mention-suggest-item-container"]').filter({ visible: true });
  if (await suggestions.count()) {
    // Some versions render the suggestions in a portal that stays open after blur.
    await page.getByText("基础信息", { exact: true }).click({ timeout: 5_000 });
    await suggestions.first().waitFor({ state: "hidden", timeout: 5_000 });
  }
}

export async function waitForDouyinPublication(page: Page) {
  await page.waitForFunction(() => {
    if (location.origin !== "https://creator.douyin.com") return false;
    return [...document.querySelectorAll('[role="alert"], [role="status"], [class*="toast" i], [class*="notice" i]')].some(node =>
      /^(作品)?发布成功[！!。]?$/.test(node.textContent?.trim() ?? "") && node.getClientRects().length > 0,
    );
  }, undefined, { timeout: 30 * 60_000 });
}
