import type { Provider } from "next-auth/providers";
import { logger } from "@/lib/logger";

export const OIDC_PROVIDER_ID = "oidc";

const DEFAULT_SCOPE = "openid profile email";
const DEFAULT_GROUPS_CLAIM = "groups";
const DEFAULT_USERNAME_CLAIM = "preferred_username";
const DEFAULT_DISPLAY_NAME = "SSO";

const env = (name: string) => process.env[name]?.trim() ?? "";

const list = (name: string) =>
  env(name)
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

export function isUsableIssuer(issuer: string): boolean {
  let url: URL;
  try {
    url = new URL(issuer);
  } catch {
    logger.error("OIDC provider disabled: AUTH_OIDC_ISSUER is not a valid URL", { issuer });
    return false;
  }

  if (url.protocol === "https:") return true;

  const isLoopback =
    url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (isLoopback) return true;

  logger.error("OIDC provider disabled: AUTH_OIDC_ISSUER must use https outside loopback", {
    issuer,
  });
  return false;
}

export function isOidcConfigured(): boolean {
  const issuer = env("AUTH_OIDC_ISSUER");
  if (!issuer || !env("AUTH_OIDC_ID") || !env("AUTH_OIDC_SECRET")) return false;
  return isUsableIssuer(issuer);
}

export function oidcDisplayName(): string {
  return env("AUTH_OIDC_NAME") || DEFAULT_DISPLAY_NAME;
}

export function oidcProvider(): Provider {
  return {
    id: OIDC_PROVIDER_ID,
    name: oidcDisplayName(),
    type: "oidc",
    issuer: env("AUTH_OIDC_ISSUER"),
    clientId: env("AUTH_OIDC_ID"),
    clientSecret: env("AUTH_OIDC_SECRET"),
    authorization: { params: { scope: env("AUTH_OIDC_SCOPE") || DEFAULT_SCOPE } },
    checks: ["pkce", "state"],
  };
}

function claim(profile: Record<string, unknown> | undefined, name: string): unknown {
  return profile?.[name];
}

function stringClaim(profile: Record<string, unknown> | undefined, name: string): string {
  const value = claim(profile, name);
  return typeof value === "string" ? value.trim() : "";
}

function groupClaims(profile: Record<string, unknown> | undefined, name: string): string[] {
  const value = claim(profile, name);

  const raw = Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : typeof value === "string"
      ? value.split(/[,\s]+/)
      : [];

  return raw.map((entry) => entry.trim().toLowerCase()).filter(Boolean);
}

function verifiedEmail(profile: Record<string, unknown> | undefined): string {
  const email = stringClaim(profile, "email").toLowerCase();
  if (!email) return "";

  const verified = claim(profile, "email_verified");
  if (verified === true || verified === "true") return email;

  logger.warn("OIDC email ignored for authorization: email_verified is not true", { email });
  return "";
}

export interface OidcIdentity {
  subject: string;
  email: string;
  groups: string[];
}

const MAX_STORED_GROUPS = 32;
const MAX_GROUP_LENGTH = 96;

export function oidcIdentity(profile: Record<string, unknown> | undefined): OidcIdentity {
  return {
    subject: stringClaim(profile, "sub"),
    email: verifiedEmail(profile),
    groups: groupClaims(profile, env("AUTH_OIDC_GROUPS_CLAIM") || DEFAULT_GROUPS_CLAIM)
      .filter((group) => group.length <= MAX_GROUP_LENGTH)
      .slice(0, MAX_STORED_GROUPS),
  };
}

export function authorizeOidc(profile: Record<string, unknown> | undefined): boolean {
  return authorizeOidcIdentity(oidcIdentity(profile));
}

export function authorizeOidcIdentity(identity: OidcIdentity): boolean {
  const { subject } = identity;
  if (!subject) {
    logger.warn("Portal access denied: OIDC identity carries no `sub` claim");
    return false;
  }

  const subjects = list("AUTH_ALLOWED_OIDC_SUBJECTS");
  const emails = list("AUTH_ALLOWED_OIDC_EMAILS");
  const domains = list("AUTH_ALLOWED_OIDC_DOMAINS").map((domain) => domain.replace(/^@/, ""));
  const groups = list("AUTH_ALLOWED_OIDC_GROUPS");

  if (!subjects.length && !emails.length && !domains.length && !groups.length) {
    logger.error(
      "Portal access denied: OIDC is configured but no AUTH_ALLOWED_OIDC_* rule is set, " +
        "so every account would otherwise be admitted",
    );
    return false;
  }

  if (subjects.includes(subject.toLowerCase())) return true;

  const email = identity.email;
  if (email) {
    if (emails.includes(email)) return true;

    const domain = email.slice(email.lastIndexOf("@") + 1);
    if (domain && domains.includes(domain)) return true;
  }

  if (groups.length && identity.groups.some((group) => groups.includes(group))) return true;

  logger.warn("Portal access denied: OIDC account matches no allow-list rule", {
    subject,
    email: email || "(none or unverified)",
  });
  return false;
}

export function oidcUsername(profile: Record<string, unknown> | undefined): string {
  const claimName = env("AUTH_OIDC_USERNAME_CLAIM") || DEFAULT_USERNAME_CLAIM;

  return (
    stringClaim(profile, claimName) || stringClaim(profile, "email") || stringClaim(profile, "sub")
  );
}
