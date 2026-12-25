import { type NextFetchEvent, type NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildContentSecurityPolicy, createNonce } from "@/lib/csp";
import { isRefusedEdgeRequest } from "@/lib/edge";
import { isApiPath, isPublicPath } from "@/lib/public-paths";
import { ANONYMOUS_LIMIT, ANONYMOUS_WINDOW_MS, clientAddress, rateLimit } from "@/lib/rate-limit";

const SECURITY_HEADERS = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "X-XSS-Protection": "0",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

const authenticated = auth((request) => {
  const { pathname, search } = request.nextUrl;

  const nonce = createNonce();
  const csp = buildContentSecurityPolicy(nonce);

  const applyHeaders = (response: NextResponse) => {
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      response.headers.set(key, value);
    }
    response.headers.set("Content-Security-Policy", csp);
    return response;
  };

  if (!request.auth) {
    const limited = rateLimit(
      `anonymous:${clientAddress(request.headers)}`,
      ANONYMOUS_LIMIT,
      ANONYMOUS_WINDOW_MS,
    );
    if (!limited.ok) {
      return applyHeaders(
        new NextResponse("Too many requests", {
          status: 429,
          headers: { "Retry-After": String(limited.retryAfter), "Cache-Control": "no-store" },
        }),
      );
    }
  }

  if (!request.auth && !isPublicPath(pathname)) {
    if (isApiPath(pathname)) {
      return applyHeaders(
        NextResponse.json(
          { error: "Unauthorized" },
          { status: 401, headers: { "Cache-Control": "no-store" } },
        ),
      );
    }

    const loginUrl = new URL("/login", request.nextUrl.origin);
    if (pathname !== "/") loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
    return applyHeaders(NextResponse.redirect(loginUrl));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  return applyHeaders(NextResponse.next({ request: { headers: requestHeaders } }));
});

const SESSIONLESS = /^\/(?:_next\/static\/|icon\.svg$|favicon\.ico$|sw\.js$)/;

function refusedAtEdge(): NextResponse {
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (isRefusedEdgeRequest(request.headers)) return refusedAtEdge();
  if (SESSIONLESS.test(request.nextUrl.pathname)) return NextResponse.next();
  return authenticated(request, event as unknown as Parameters<typeof authenticated>[1]);
}

export const config = {
  matcher: ["/:path*"],
};
