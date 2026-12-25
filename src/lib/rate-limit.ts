import { isIP, isIPv6 } from "node:net";
import { headers } from "next/headers";
import { allowsPublicEdge } from "@/lib/edge";

const MAX_TRACKED_KEYS = 5_000;

interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();

export interface RateLimitResult {
  ok: boolean;
  retryAfter: number;
}

function sweep(now: number): void {
  for (const [key, window] of windows) {
    if (window.resetAt <= now) windows.delete(key);
  }
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const existing = windows.get(key);

  if (!existing || existing.resetAt <= now) {
    if (existing) windows.delete(key);
    if (windows.size >= MAX_TRACKED_KEYS) sweep(now);
    if (windows.size >= MAX_TRACKED_KEYS) {
      const oldest = windows.keys().next().value;
      if (oldest !== undefined) windows.delete(oldest);
    }

    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }

  existing.count += 1;

  if (existing.count > limit) {
    return { ok: false, retryAfter: Math.ceil((existing.resetAt - now) / 1000) };
  }

  return { ok: true, retryAfter: 0 };
}

export const SIGN_IN_LIMIT = 10;
export const SIGN_IN_WINDOW_MS = 60_000;

export const ANONYMOUS_LIMIT = 120;
export const ANONYMOUS_WINDOW_MS = 60_000;

export function clientAddress(requestHeaders: Headers): string {
  if (allowsPublicEdge()) {
    const cloudflare = requestHeaders.get("cf-connecting-ip")?.trim();
    if (cloudflare && isIP(cloudflare)) return `cf:${addressKey(cloudflare)}`;
  }

  const forwarded = requestHeaders.get("x-forwarded-for");
  const entries =
    forwarded
      ?.split(",")
      .map((entry) => entry.trim())
      .filter(Boolean) ?? [];
  const last = entries.at(-1);
  return last ? addressKey(last) : "unknown";
}

export function addressKey(address: string): string {
  if (!isIPv6(address)) return address;

  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  if (mapped) return mapped[1];

  const [head, tail = ""] = address.toLowerCase().split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  const groups = address.includes("::")
    ? [...headGroups, ...Array(Math.max(missing, 0)).fill("0"), ...tailGroups]
    : headGroups;

  const prefix = groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
  return `${prefix}::/64`;
}

export async function clientKey(prefix: string): Promise<string> {
  return `${prefix}:${clientAddress(await headers())}`;
}
