import type { Provider } from "next-auth/providers";
import GitHub from "next-auth/providers/github";
import { logger } from "@/lib/logger";

export const GITHUB_PROVIDER_ID = "github";

const GITHUB_API = "https://api.github.com";
const GITHUB_API_TIMEOUT_MS = 5_000;

const env = (name: string) => process.env[name]?.trim() ?? "";

const allowedOrg = () => env("AUTH_ALLOWED_GITHUB_ORG");
const allowedTeam = () => env("AUTH_ALLOWED_GITHUB_TEAM");

export interface GitHubUserRule {
  login?: string;
  id?: string;
}

const warnedEntries = new Set<string>();

function warnOnce(entry: string, message: string): void {
  if (warnedEntries.has(entry)) return;
  warnedEntries.add(entry);
  logger.warn(message, { entry });
}

export function parseGitHubUserRule(raw: string): GitHubUserRule | null {
  const entry = raw.trim().toLowerCase();
  if (!entry) return null;

  if (/^\d+$/.test(entry)) return { id: entry };

  const pinned = /^([a-z0-9-]{1,39}):(\d+)$/.exec(entry);
  if (pinned) return { login: pinned[1], id: pinned[2] };

  if (/^[a-z0-9-]{1,39}$/.test(entry)) {
    warnOnce(
      entry,
      "AUTH_ALLOWED_GITHUB_USERS entry is not pinned to an account id; a freed login can be " +
        "re-registered by someone else. Use `login:id` (id from `gh api users/<login> --jq .id`)",
    );
    return { login: entry };
  }

  warnOnce(entry, "AUTH_ALLOWED_GITHUB_USERS entry ignored: not a login, an id, or login:id");
  return null;
}

const allowedUsers = (): GitHubUserRule[] =>
  env("AUTH_ALLOWED_GITHUB_USERS")
    .split(",")
    .map(parseGitHubUserRule)
    .filter((rule): rule is GitHubUserRule => rule !== null);

function matchesUserRule(rule: GitHubUserRule, login: string, subject: string): boolean {
  if (!rule.login && !rule.id) return false;
  if (rule.login && rule.login !== login.toLowerCase()) return false;
  if (rule.id && rule.id !== subject) return false;
  return true;
}

function isAllowListedUser(login: string, subject: string): boolean {
  return allowedUsers().some((rule) => matchesUserRule(rule, login, subject));
}

export type GitHubGrant = { via: "user" } | { via: "org"; org: string; team?: string };

export function isGitHubConfigured(): boolean {
  return Boolean(env("AUTH_GITHUB_ID") && env("AUTH_GITHUB_SECRET"));
}

export function githubProvider(): Provider {
  const scope = ["read:user", "user:email", ...(allowedOrg() ? ["read:org"] : [])].join(" ");
  return GitHub({ authorization: { params: { scope } } });
}

async function githubGet(path: string, token: string): Promise<Response> {
  return fetch(`${GITHUB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(GITHUB_API_TIMEOUT_MS),
    cache: "no-store",
  });
}

async function isActiveOrgMember(org: string, token: string): Promise<boolean> {
  const response = await githubGet(`/user/memberships/orgs/${encodeURIComponent(org)}`, token);
  if (!response.ok) return false;

  const membership = (await response.json()) as { state?: string };
  return membership.state === "active";
}

async function isActiveTeamMember(
  org: string,
  team: string,
  login: string,
  token: string,
): Promise<boolean> {
  const response = await githubGet(
    `/orgs/${encodeURIComponent(org)}/teams/${encodeURIComponent(team)}/memberships/${encodeURIComponent(login)}`,
    token,
  );
  if (!response.ok) return false;

  const membership = (await response.json()) as { state?: string };
  return membership.state === "active";
}

async function grantFor(
  login: string,
  subject: string,
  token: string | undefined,
): Promise<GitHubGrant | null> {
  if (isAllowListedUser(login, subject)) return { via: "user" };

  const org = allowedOrg();
  if (!org) return null;

  if (!token) {
    logger.warn("Portal sign-in denied: GitHub returned no access token", { login });
    return null;
  }

  try {
    if (!(await isActiveOrgMember(org, token))) return null;

    const team = allowedTeam();
    if (team) {
      return (await isActiveTeamMember(org, team, login, token)) ? { via: "org", org, team } : null;
    }

    return { via: "org", org };
  } catch (error) {
    logger.error("Portal sign-in denied: GitHub membership check failed", {
      login,
      reason: error instanceof Error ? error.message : "unknown error",
    });
    return null;
  }
}

export function githubUsername(profile: Record<string, unknown> | undefined): string {
  return typeof profile?.login === "string" ? profile.login : "";
}

export function githubSubject(profile: Record<string, unknown> | undefined): string {
  const id = profile?.id;
  if (typeof id === "number" && Number.isFinite(id)) return String(id);
  if (typeof id === "string" && id.trim()) return id.trim();
  return "";
}

export function reauthorizeGitHub(
  identity: { login: string; subject: string },
  grant: GitHubGrant | undefined,
): boolean {
  const { login, subject } = identity;
  if (!login || !grant) return deny(login, "no sign-in grant recorded");

  if (grant.via === "user") {
    return isAllowListedUser(login, subject) || deny(login, "removed from the user allow-list");
  }

  const org = allowedOrg().toLowerCase();
  if (!org || grant.org.toLowerCase() !== org) return deny(login, "org rule changed");

  const team = allowedTeam().toLowerCase();
  if (team && grant.team?.toLowerCase() !== team) return deny(login, "team rule changed");

  return true;
}

function deny(login: string, reason: string): false {
  logger.warn("Portal access denied: GitHub session no longer matches a rule", {
    login: login || "(none)",
    reason,
  });
  return false;
}

export async function authorizeGitHub(
  profile: Record<string, unknown> | undefined,
  accessToken: string | undefined,
): Promise<GitHubGrant | null> {
  const login = githubUsername(profile);
  if (!login) return null;

  const grant = await grantFor(login, githubSubject(profile), accessToken);
  if (!grant) {
    logger.warn("Portal sign-in denied: not an authorized GitHub member", { login });
  }

  return grant;
}
