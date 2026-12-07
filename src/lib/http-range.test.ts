import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileRangeResponse, parseRange, rangeResponse } from "./http-range";

const req = (range?: string) => new Request("http://x/", { headers: range ? { range } : {} });

test("parseRange handles open, suffix and invalid ranges", () => {
  assert.equal(parseRange(null, 10), null);
  assert.deepEqual(parseRange("bytes=2-4", 10), { start: 2, end: 4 });
  assert.deepEqual(parseRange("bytes=5-", 10), { start: 5, end: 9 });
  assert.deepEqual(parseRange("bytes=-3", 10), { start: 7, end: 9 });
  assert.deepEqual(parseRange("bytes=2-99", 10), { start: 2, end: 9 });
  assert.equal(parseRange("bytes=10-", 10), "invalid");
  assert.equal(parseRange("bytes=4-2", 10), "invalid");
  assert.equal(parseRange("bytes=-", 10), "invalid");
  assert.equal(parseRange("items=1-2", 10), "invalid");
});

test("fileRangeResponse streams the requested slice from disk and matches the buffer variant", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "range-"));
  try {
    const file = path.join(dir, "a.bin"), bytes = Buffer.from("0123456789");
    await writeFile(file, bytes);
    const full = await fileRangeResponse(req(), file, { "Content-Type": "video/mp4" });
    assert.equal(full.status, 200);
    assert.equal(await full.text(), "0123456789");
    for (const range of ["bytes=2-4", "bytes=-3", "bytes=7-"]) {
      const streamed = await fileRangeResponse(req(range), file, {}), buffered = rangeResponse(req(range), bytes, {});
      assert.equal(streamed.status, 206);
      assert.equal(streamed.headers.get("content-range"), buffered.headers.get("content-range"));
      assert.equal(await streamed.text(), await buffered.text());
    }
    assert.equal((await fileRangeResponse(req("bytes=50-"), file, {})).status, 416);
    const tagged = await fileRangeResponse(req(), file, { "Cache-Control": "no-cache" }, { etagTag: "thumb" });
    const etag = tagged.headers.get("etag");
    assert.ok(etag);
    const notModified = await fileRangeResponse(new Request("http://x/", { headers: { "if-none-match": etag } }), file, { "Cache-Control": "no-cache" }, { etagTag: "thumb" });
    assert.equal(notModified.status, 304);
    assert.equal(await notModified.text(), "");
    await assert.rejects(fileRangeResponse(req(), path.join(dir, "missing.bin"), {}));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
