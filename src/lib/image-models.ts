export const imageModels = [
  { id: "grsai:gpt-image-2", label: "Grsai · GPT Image 2", highResolution: false },
  { id: "grsai:gpt-image-2.5", label: "Grsai · GPT Image 2.5", highResolution: false },
  { id: "grsai:gpt-image-2.6", label: "Grsai · GPT Image 2.6", highResolution: false },
  { id: "toapis:gpt-image-2", label: "ToAPIs · GPT Image 2", highResolution: true },
] as const;
export type ImageModel = typeof imageModels[number]["id"];
export const DEFAULT_IMAGE_MODEL: ImageModel = "grsai:gpt-image-2.6";
export const LEGACY_IMAGE_MODEL: ImageModel = "toapis:gpt-image-2";
export function normalizeImageModel(value: unknown): ImageModel {
  return imageModels.find(m => m.id === value)?.id ?? LEGACY_IMAGE_MODEL;
}
export const supportsHighResolution = (value: unknown) => imageModels.find(m => m.id === normalizeImageModel(value))!.highResolution;
