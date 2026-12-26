import { logger } from "@/lib/logger";

export const MAX_SESSION_AGE_MS = 24 * 60 * 60 * 1000;

const ISO_INSTANT =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/;

function sessionsValidFrom(): number {
  const configured = process.env.PORTAL_SESSIONS_VALID_FROM?.trim();
  if (!configured) return Number.NEGATIVE_INFINITY;

  const instant = ISO_INSTANT.test(configured) ? Date.parse(configured) : Number.NaN;
  if (!Number.isNaN(instant)) return instant;

  logger.error(
    "Every portal session is refused: PORTAL_SESSIONS_VALID_FROM is not an ISO 8601 date, " +
      "or a date and time with a zone, such as 2026-01-31T18:00:00Z",
  );
  return Number.POSITIVE_INFINITY;
}

export function isSessionCurrent(signedInAt: unknown): boolean {
  if (typeof signedInAt !== "number") return false;

  const age = Date.now() - signedInAt;
  return age >= 0 && age < MAX_SESSION_AGE_MS && signedInAt >= sessionsValidFrom();
}
