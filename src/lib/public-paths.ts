const PUBLIC_PATHS: ReadonlySet<string> = new Set(["/login", "/api/health", "/robots.txt"]);

const PUBLIC_PREFIXES: readonly string[] = ["/api/auth/"];

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}
