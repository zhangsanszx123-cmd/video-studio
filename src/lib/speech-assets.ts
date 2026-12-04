import path from "node:path";
import { workspaceRoot } from "./studio-data";
import type { Caption, TimedWord } from "./subtitles";
export type SpeechAsset = { text: string; captions: Caption[]; words?: TimedWord[]; speed?: number };
export const speechDirectory = () => path.join(workspaceRoot(), "speech");
export function speechPath(id: string, extension: "mp3" | "json" | "srt") {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) throw new Error("配音 ID 无效。");
  return path.join(speechDirectory(), `${id}.${extension}`);
}
