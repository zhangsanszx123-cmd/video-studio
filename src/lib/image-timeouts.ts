export const IMAGE_PROVIDER_QUERY_MS = 30_000;
export const IMAGE_DOWNLOAD_MS = 60_000;
// A query may also download the finished image before it can return a local URL.
export const IMAGE_CLIENT_QUERY_MS = IMAGE_PROVIDER_QUERY_MS + IMAGE_DOWNLOAD_MS + 30_000;
