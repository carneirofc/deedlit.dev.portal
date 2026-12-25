import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { clientAddress, rateLimit, SIGN_IN_LIMIT, SIGN_IN_WINDOW_MS } from "@/lib/rate-limit";

const LIMITED = /^\/api\/auth\/(signin|callback)\//;

function limited(request: NextRequest): Response | null {
  const match = LIMITED.exec(request.nextUrl.pathname);
  if (!match) return null;

  const bucket = match[1] === "callback" ? "sign-in-callback" : "sign-in";
  const result = rateLimit(
    `${bucket}:${clientAddress(request.headers)}`,
    SIGN_IN_LIMIT,
    SIGN_IN_WINDOW_MS,
  );
  if (result.ok) return null;

  return new Response("Too many requests", {
    status: 429,
    headers: { "Retry-After": String(result.retryAfter), "Cache-Control": "no-store" },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  return limited(request) ?? handlers.GET(request);
}

export async function POST(request: NextRequest): Promise<Response> {
  return limited(request) ?? handlers.POST(request);
}
