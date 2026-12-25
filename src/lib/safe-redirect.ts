export const CALLBACK_FALLBACK = "/";

const PROBE_ORIGIN = "http://callback.invalid";

const MAX_LENGTH = 2048;

// biome-ignore lint/suspicious/noControlCharactersInRegex: matching them is the point
const SUSPICIOUS = /[\u0000-\u001F\u007F\\]/;

export function sameOriginPath(raw: string | undefined | null): string | null {
  if (!raw || raw.length > MAX_LENGTH) return null;
  if (SUSPICIOUS.test(raw)) return null;
  if (!raw.startsWith("/")) return null;

  let url: URL;
  try {
    url = new URL(raw, PROBE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PROBE_ORIGIN) return null;

  const path = `${url.pathname}${url.search}${url.hash}`;
  if (/^\/(\/|%2f|%5c)/i.test(path)) return null;
  return path;
}

function isAppPage(path: string): boolean {
  const pathname = path.replace(/[?#].*$/, "");
  if (pathname === "/login" || pathname.startsWith("/login/")) return false;
  if (pathname === "/api" || pathname.startsWith("/api/")) return false;
  return true;
}

export function safeCallbackUrl(raw: string | undefined | null): string {
  const path = sameOriginPath(raw);
  return path && isAppPage(path) ? path : CALLBACK_FALLBACK;
}

export function safeAuthRedirect(url: string, baseUrl: string): string {
  if (url.startsWith("/")) {
    const path = sameOriginPath(url);
    return path ? `${baseUrl}${path}` : baseUrl;
  }

  if (SUSPICIOUS.test(url)) return baseUrl;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return baseUrl;
  }
  if (parsed.origin !== new URL(baseUrl).origin) return baseUrl;

  const path = sameOriginPath(`${parsed.pathname}${parsed.search}${parsed.hash}`);
  return path ? `${baseUrl}${path}` : baseUrl;
}
