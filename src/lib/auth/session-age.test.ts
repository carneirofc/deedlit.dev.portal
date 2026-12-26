import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/logger";
import { isSessionCurrent, MAX_SESSION_AGE_MS } from "./session-age";

const NOW = Date.parse("2026-06-15T12:00:00Z");
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "");
});
afterEach(() => vi.useRealTimers());

describe("isSessionCurrent — how long ago the sign-in was", () => {
  it.each([0, HOUR, 23 * HOUR])("keeps a sign-in from %d ms ago", (age) => {
    expect(isSessionCurrent(NOW - age)).toBe(true);
  });

  it("ends a session at the absolute limit, however recently it was used", () => {
    expect(MAX_SESSION_AGE_MS).toBe(24 * HOUR);
    expect(isSessionCurrent(NOW - MAX_SESSION_AGE_MS + 1)).toBe(true);
    expect(isSessionCurrent(NOW - MAX_SESSION_AGE_MS)).toBe(false);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["text", String(NOW)],
    ["not a number", Number.NaN],
    ["in the future", NOW + 1],
  ])("refuses a sign-in time that is %s", (_label, signedInAt) => {
    expect(isSessionCurrent(signedInAt)).toBe(false);
  });
});

describe("isSessionCurrent — PORTAL_SESSIONS_VALID_FROM", () => {
  it.each(["2026-06-15T11:00:00Z", "2026-06-15T13:00:00+02:00", "2026-06-15T11:00Z"])(
    "refuses only the sessions that began before %s",
    (validFrom) => {
      vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", validFrom);
      expect(isSessionCurrent(NOW - HOUR)).toBe(true);
      expect(isSessionCurrent(NOW - HOUR - 1)).toBe(false);
    },
  );

  it("reads a bare date as midnight UTC", () => {
    vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "2026-06-15");
    expect(isSessionCurrent(NOW - 12 * HOUR)).toBe(true);
    expect(isSessionCurrent(NOW - 12 * HOUR - 1)).toBe(false);
  });

  it("refuses even a fresh sign-in while the date is ahead", () => {
    vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "2026-06-16");
    expect(isSessionCurrent(NOW)).toBe(false);
  });

  it.each(["1.7667e+09", "1766700000", "yesterday", "2026-06-15T11:00:00", "2026-13-40"])(
    "refuses every session and says so when the value is %s",
    (validFrom) => {
      const error = vi.spyOn(logger, "error").mockImplementation(() => {});
      vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", validFrom);
      expect(isSessionCurrent(NOW)).toBe(false);
      expect(error).toHaveBeenCalledOnce();
    },
  );
});
