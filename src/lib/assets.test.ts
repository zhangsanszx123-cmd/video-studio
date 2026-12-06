import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedImageUrl } from "./assets";

test("provider image hosts are allowed, everything else is rejected", () => {
  for (const ok of ["https://files.toapis.xyz/a.png", "https://toapis.cn/x.png", "https://cdn.toapis.com/y.webp"]) assert.equal(allowedImageUrl(ok).href, ok);
  for (const bad of ["http://files.toapis.xyz/a.png", "https://toapis.xyz.evil.com/a.png", "https://eviltoapis.xyz/a.png", "https://example.com/a.png"]) assert.throws(() => allowedImageUrl(bad), /允许的素材域名/);
});
