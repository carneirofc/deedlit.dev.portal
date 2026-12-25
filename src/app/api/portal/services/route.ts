import { NextResponse } from "next/server";
import { auth, sessionKey } from "@/auth";
import { getPortalSnapshot } from "@/features/services/server/snapshot";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const LIMIT = 30;
const WINDOW_MS = 60_000;

export async function GET() {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limited = rateLimit(`portal-services:${sessionKey(session)}`, LIMIT, WINDOW_MS);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

  const { apps, health, collectedAt, degraded } = await getPortalSnapshot();

  if (degraded && !degraded.servingLastGood) {
    return NextResponse.json(
      {
        error: "Service discovery unavailable",
        degraded: { reason: degraded.reason, since: degraded.since },
      },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } },
    );
  }

  return NextResponse.json(
    {
      collectedAt,
      ...(degraded ? { degraded: { reason: degraded.reason, since: degraded.since } } : {}),
      services: apps.map((app) => ({
        id: app.id,
        name: app.name,
        description: app.description,
        host: app.host,
        url: app.url,
        namespace: app.namespace,
        category: app.category,
        health: health[app.id] ?? { state: "unknown", checkedAt: new Date().toISOString() },
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
