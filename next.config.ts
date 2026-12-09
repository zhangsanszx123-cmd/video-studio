import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  logging: { incomingRequests: { ignore: [/^\/api\/local\/bootstrap(?:\?|$)/] } },
  output: process.platform === 'win32' ? undefined : 'standalone',
};

export default nextConfig;
