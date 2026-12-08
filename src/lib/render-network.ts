import { createServer } from "node:net";
import type { ChromiumOptions } from "@remotion/renderer";

// Remotion serves on IPv4; localhost can otherwise reach another IPv6 listener or a proxy.
export const renderChromiumOptions: ChromiumOptions = {
  headless: true,
  gl: "swangle",
  flags: { "no-proxy-server": true, "host-resolver-rules": "MAP localhost 127.0.0.1" },
};

export async function renderPort(): Promise<number> {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: 0, exclusive: true }, () => {
      const address = server.address();
      if (!address || typeof address === "string") { server.close(); reject(new Error("无法分配渲染端口。")); return; }
      server.close(error => error ? reject(error) : resolve(address.port));
    });
  });
}
