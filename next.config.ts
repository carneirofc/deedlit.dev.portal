import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // `next dev` would otherwise rewrite blocks in AGENTS.md on every start.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Don't advertise the framework. Everything else security-header shaped
  // lives in src/proxy.ts, where the per-request CSP nonce is generated.
  poweredByHeader: false,
  output: "standalone",
  async redirects() {
    // The dashboard used to live at /portal; it is the whole app now. Kept so
    // bookmarks and the old login callback keep working. The target is still
    // behind the proxy's session check.
    return [
      { source: "/portal", destination: "/", permanent: true },
      { source: "/portal/:path*", destination: "/", permanent: true }
    ];
  }
};

/**
 * `pnpm dev:local` swaps the cluster snapshot for made-up services. Tied to the
 * dev server phase as well as the variable, so no build can ever contain it.
 */
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER || process.env.PORTAL_DEMO_SERVICES !== "true") {
    return nextConfig;
  }
  return {
    ...nextConfig,
    turbopack: {
      resolveAlias: { "@/features/services/server/snapshot": "./dev/demo-snapshot.ts" }
    }
  };
}
