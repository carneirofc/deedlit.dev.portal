import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  agentRules: false,
  experimental: { agentUpgrade: false, proxyClientMaxBodySize: "64kb" },
  poweredByHeader: false,
  output: "standalone",
  async redirects() {
    return [
      { source: "/portal", destination: "/", permanent: true },
      { source: "/portal/:path*", destination: "/", permanent: true },
    ];
  },
};

export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER || process.env.PORTAL_DEMO_SERVICES !== "true") {
    return nextConfig;
  }
  return {
    ...nextConfig,
    turbopack: {
      resolveAlias: { "@/features/services/server/snapshot": "./dev/demo-snapshot.ts" },
    },
  };
}
