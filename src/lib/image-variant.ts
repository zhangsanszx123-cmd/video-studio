export type ImageVariant = "thumb" | "preview";

export function parseImageVariant(raw: string | null | undefined): ImageVariant | undefined {
  return raw === "thumb" || raw === "preview" ? raw : undefined;
}

/** Appends a supported variant query parameter to internal image asset URLs only. */
export function withImageVariant(url: string, variant: ImageVariant): string {
  if (!url) return url;
  if (!/^\/api\/(?:assets\/[^/?#]+|public\/projects\/[^/?#]+\/media\/(?:image|cover-3x4|cover-4x3))(?:[?#]|$)/.test(url)) return url;
  const [withoutHash, hash] = url.split("#", 2);
  const [pathname, search = ""] = withoutHash.split("?", 2);
  const params = new URLSearchParams(search);
  params.set("variant", variant);
  return `${pathname}?${params.toString()}${hash !== undefined ? `#${hash}` : ""}`;
}
