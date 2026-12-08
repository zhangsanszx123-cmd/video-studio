import "server-only";
import { timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { withLock } from "./lock";
import { GRSAI_NODES } from "./grsai";

export const localKeys = ["GRSAI_API_KEY", "TOAPIS_API_KEY", "VOLCENGINE_TTS_API_KEY", "TIKHUB_API_KEY"] as const;
const fields = [...localKeys, "GRSAI_BASE_URL", "TOAPIS_BASE_URL", "VOLCENGINE_TTS_VOICE_ID"] as const;
type Settings = Partial<Record<typeof fields[number], string>>;
export const localMode = () => process.env.YINGKE_LOCAL_MODE === "1" && !!process.env.YINGKE_LOCAL_TOKEN;
const file = () => path.join(/*turbopackIgnore: true*/ process.env.YINGKE_LOCAL_HOME || "", "settings.json");
const equal = (a: string, b: string) => /^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export function localAuthorized(request: Request, bootstrap = false) {
  if (!localMode()) return false;
  const url = new URL(request.url);
  const expected = new URL(process.env.APP_URL || "http://127.0.0.1:3100");
  const host = request.headers.get("host") || url.host;
  if (host !== expected.host || !["127.0.0.1", "localhost"].includes(url.hostname)) return false;
  const origin = request.headers.get("origin");
  if (origin && origin !== expected.origin) return false;
  if (!["GET", "HEAD"].includes(request.method) && origin !== expected.origin) return false;
  const token = bootstrap ? url.searchParams.get("token") || "" : request.headers.get("cookie")?.match(/(?:^|;\s*)yingke_local=([a-f0-9]+)/)?.[1] || "";
  return equal(token, process.env.YINGKE_LOCAL_TOKEN || "");
}
export async function loadLocalSettings(): Promise<Settings> {
  try {
    const data = JSON.parse(await readFile(file(), "utf8"));
    return Object.fromEntries(fields.filter(key => typeof data[key] === "string").map(key => [key, data[key]]));
  } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return {}; throw error; }
}
export async function localSettingsSummary() {
  const data = await loadLocalSettings();
  return { configured: Object.fromEntries(localKeys.map(key => [key, !!data[key]])), grsaiBaseUrl: data.GRSAI_BASE_URL || GRSAI_NODES[0], baseUrl: data.TOAPIS_BASE_URL || "https://toapis.cn/v1", voiceId: data.VOLCENGINE_TTS_VOICE_ID || "multi_female_mizai_v3_uranus_bigtts" };
}
export async function saveLocalSettings(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("配置格式无效。");
  const patch = input as Record<string, unknown>;
  for (const key of fields) if (patch[key] !== undefined && (typeof patch[key] !== "string" || (patch[key] as string).length > 2048 || /[\r\n\0]/.test(patch[key] as string))) throw new Error("配置内容无效。");
  const clears = Array.isArray(patch.clearKeys) ? patch.clearKeys : [];
  if (clears.some(key => !localKeys.includes(key))) throw new Error("无效的清除选项。");
  return withLock("local-settings", async () => {
    const settings = await loadLocalSettings();
    for (const key of localKeys) {
      if (clears.includes(key)) delete settings[key];
      else if (typeof patch[key] === "string" && patch[key].trim()) settings[key] = patch[key].trim();
    }
    const base = typeof patch.TOAPIS_BASE_URL === "string" ? patch.TOAPIS_BASE_URL.trim().replace(/\/$/, "") : settings.TOAPIS_BASE_URL || "https://toapis.cn/v1";
    const url = new URL(base);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error("请填写有效的 API 地址，不包含密钥或查询参数。");
    settings.TOAPIS_BASE_URL = base;
    const grsai = typeof patch.GRSAI_BASE_URL === "string" ? patch.GRSAI_BASE_URL.trim().replace(/\/$/, "") : settings.GRSAI_BASE_URL || GRSAI_NODES[0];
    if (!GRSAI_NODES.some(node => node === grsai)) throw new Error("Grsai 节点请选择国内或全球官方节点。");
    settings.GRSAI_BASE_URL = grsai;
    settings.VOLCENGINE_TTS_VOICE_ID = typeof patch.VOLCENGINE_TTS_VOICE_ID === "string" ? patch.VOLCENGINE_TTS_VOICE_ID.trim() : settings.VOLCENGINE_TTS_VOICE_ID || "multi_female_mizai_v3_uranus_bigtts";
    await mkdir(path.dirname(file()), { recursive: true });
    await writeFile(`${file()}.tmp`, JSON.stringify(settings, null, 2), { mode: 0o600 });
    await rename(`${file()}.tmp`, file());
    for (const key of fields) { if (settings[key]) process.env[key] = settings[key]; else delete process.env[key]; }
    return localSettingsSummary();
  });
}
