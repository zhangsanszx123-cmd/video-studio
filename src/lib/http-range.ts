import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

/** Parses a single-range `Range` header against a resource size; `null` means no range, `"invalid"` means 416. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | "invalid" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return "invalid";
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start > end || start >= size ? "invalid" : { start, end };
}

const unsatisfiable = (size: number) => new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });

/** Serves bytes with HTTP Range support so <video>/<audio> elements can seek. */
export function rangeResponse(request: Request, bytes: Buffer, headers: Record<string, string>) {
  const base = { ...headers, "Accept-Ranges": "bytes" };
  const range = parseRange(request.headers.get("range"), bytes.length);
  if (!range) return new Response(new Uint8Array(bytes), { headers: { ...base, "Content-Length": String(bytes.length) } });
  if (range === "invalid") return unsatisfiable(bytes.length);
  return new Response(new Uint8Array(bytes.subarray(range.start, range.end + 1)), { status: 206, headers: { ...base, "Content-Range": `bytes ${range.start}-${range.end}/${bytes.length}`, "Content-Length": String(range.end - range.start + 1) } });
}

export function fileEtag(size: number, mtimeMs: number, tag = "") {
  return `"${size.toString(36)}-${Math.trunc(mtimeMs).toString(36)}${tag ? `-${tag}` : ""}"`;
}

export function etagMatches(header: string | null, etag: string) {
  if (!header) return false;
  const target = etag.replace(/^W\//, "");
  return header.split(",").some(part => {
    const token = part.trim();
    return token === "*" || token.replace(/^W\//, "") === target;
  });
}

/** Like rangeResponse, but streams from disk so large files are never held in memory. Throws if the file is missing. */
export async function fileRangeResponse(request: Request, file: string, headers: Record<string, string>, options?: { etagTag?: string }) {
  const { size, mtimeMs } = await stat(file);
  const etag = headers.ETag || headers.etag || (options?.etagTag !== undefined ? fileEtag(size, mtimeMs, options.etagTag) : undefined);
  const base = { ...headers, ...(etag ? { ETag: etag } : {}), "Accept-Ranges": "bytes" };
  const rangeHeader = request.headers.get("range");
  if (etag && !rangeHeader && etagMatches(request.headers.get("if-none-match"), etag)) {
    return new Response(null, { status: 304, headers: base });
  }
  const range = parseRange(rangeHeader, size);
  if (range === "invalid") return unsatisfiable(size);
  const body = (options?: { start: number; end: number }) => Readable.toWeb(createReadStream(file, options)) as unknown as ReadableStream;
  if (!range) return new Response(body(), { headers: { ...base, "Content-Length": String(size) } });
  return new Response(body(range), { status: 206, headers: { ...base, "Content-Range": `bytes ${range.start}-${range.end}/${size}`, "Content-Length": String(range.end - range.start + 1) } });
}
