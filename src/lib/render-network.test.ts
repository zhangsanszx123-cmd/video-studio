import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { renderPort } from "./render-network";

test("rendering uses a free IPv4 port while another local listener stays active", async () => {
  const app = createServer();
  await new Promise<void>(resolve => app.listen({ port: 0, host: "127.0.0.1", exclusive: true }, resolve));
  try {
    const appAddress = app.address();
    assert.ok(appAddress && typeof appAddress !== "string");
    const port = await renderPort();
    assert.notEqual(port, appAddress.port);
    const renderer = createServer();
    await new Promise<void>((resolve, reject) => { renderer.once("error", reject); renderer.listen({ port, host: "127.0.0.1", exclusive: true }, resolve); });
    await new Promise<void>((resolve, reject) => renderer.close(error => error ? reject(error) : resolve()));
    assert.equal(app.listening, true);
  } finally { await new Promise<void>((resolve, reject) => app.close(error => error ? reject(error) : resolve())); }
});
