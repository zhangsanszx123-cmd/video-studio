export const storyboardModels = [
  { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
  { id: "gpt-6.1-sol", label: "GPT 6.1 Sol" },
] as const;

export type StoryboardModel = typeof storyboardModels[number]["id"];
export const DEFAULT_STORYBOARD_MODEL: StoryboardModel = "deepseek-v4-pro";
export function isStoryboardModel(value: unknown): value is StoryboardModel {
  return storyboardModels.some(model => model.id === value);
}
export function normalizeStoryboardModel(value: unknown): StoryboardModel {
  return isStoryboardModel(value) ? value : DEFAULT_STORYBOARD_MODEL;
}
