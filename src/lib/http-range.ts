/** Serves bytes with HTTP Range support so <video>/<audio> elements can seek. */
export function rangeResponse(request: Request, bytes: Buffer, headers: Record<string, string>) {
  const base = { ...headers, "Accept-Ranges": "bytes" };
  const range = request.headers.get("range");
  if (!range) return new Response(new Uint8Array(bytes), { headers: { ...base, "Content-Length": String(bytes.length) } });
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}` } });
  const start = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
  if (start > end || start >= bytes.length) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}` } });
  return new Response(new Uint8Array(bytes.subarray(start, end + 1)), { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${bytes.length}`, "Content-Length": String(end - start + 1) } });
}
