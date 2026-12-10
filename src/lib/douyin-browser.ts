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

const aiDeclarationText = "内容由AI生成";

async function aiDeclarationChecked(page: Page) {
  const checked = page.locator([
    `label:has-text("${aiDeclarationText}") input[type="radio"]:checked`,
    `label:has-text("${aiDeclarationText}") input[type="checkbox"]:checked`,
    `[role="radio"][aria-checked="true"]:has-text("${aiDeclarationText}")`,
    `[role="checkbox"][aria-checked="true"]:has-text("${aiDeclarationText}")`,
  ].join(", "));
  if (await checked.count()) return true;

  // In the current editor the collapsed row displays the chosen declaration as
  // plain text, while the option list is only present after the row is opened.
  const labels = page.getByText("自主声明", { exact: true }).filter({ visible: true });
  return labels.evaluateAll((nodes, selected) => nodes.some(node => {
    let container = node.parentElement;
    for (let depth = 0; container && depth < 4; depth += 1, container = container.parentElement) {
      const text = container.textContent?.replace(/\s/g, "") ?? "";
      if (text.includes(selected) && text.length < 80) return true;
    }
    return false;
  }), aiDeclarationText);
}

export async function selectDouyinAiDeclaration(page: Page) {
  if (!isDouyinEditor(page.url())) throw new Error("Creator editor is unavailable");
  if (await aiDeclarationChecked(page)) return;

  const declaration = page.getByText("自主声明", { exact: true }).filter({ visible: true });
  await declaration.first().waitFor({ state: "visible", timeout: 15_000 });
  await declaration.first().click();

  const optionText = page.getByText(aiDeclarationText, { exact: true }).filter({ visible: true });
  await optionText.last().waitFor({ state: "visible", timeout: 5_000 });
  await optionText.last().click({ force: true });

  if (!await aiDeclarationChecked(page)) {
    const input = page.locator([
      `label:has-text("${aiDeclarationText}") input[type="radio"]`,
      `label:has-text("${aiDeclarationText}") input[type="checkbox"]`,
      `input[type="radio"]:near(:text("${aiDeclarationText}"))`,
      `input[type="checkbox"]:near(:text("${aiDeclarationText}"))`,
    ].join(", ")).last();
    await input.evaluate(node => {
      if (!(node instanceof HTMLInputElement)) throw new Error("AI declaration input is unavailable");
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set;
      setter?.call(node, true);
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  const confirm = page.getByRole("button", { name: /^(确定|确认|完成)$/ }).filter({ visible: true });
  if (await confirm.count()) await confirm.last().click();
  if (!await aiDeclarationChecked(page)) throw new Error("AI declaration was not selected");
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
