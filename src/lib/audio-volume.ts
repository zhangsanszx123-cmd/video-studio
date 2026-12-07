export const MAX_NARRATION_VOLUME = 2;
/** A missing legacy value keeps the original narration level; zero is mute, two doubles gain. */
export function normalizeNarrationVolume(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_NARRATION_VOLUME ? value : 1;
}
