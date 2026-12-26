import NextAuth, { type Session } from "next-auth";
import type { JWT } from "next-auth/jwt";
import type { Provider } from "next-auth/providers";
import {
  authorizeGitHub,
  GITHUB_PROVIDER_ID,
  githubProvider,
  githubSubject,
  githubUsername,
  isGitHubConfigured,
  reauthorizeGitHub,
} from "@/lib/auth/github";
import {
  authorizeOidc,
  authorizeOidcIdentity,
  isOidcConfigured,
  OIDC_PROVIDER_ID,
  oidcDisplayName,
  oidcIdentity,
  oidcProvider,
  oidcUsername,
} from "@/lib/auth/oidc";
import { isSessionCurrent } from "@/lib/auth/session-age";
import { logger } from "@/lib/logger";
import { safeAuthRedirect } from "@/lib/safe-redirect";

const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

const MIN_SECRET_LENGTH = 32;

export function hasUsableSecret(): boolean {
  const secret = process.env.AUTH_SECRET ?? "";
  if (secret.length >= MIN_SECRET_LENGTH) return true;

  logger.error(
    "Portal sign-in denied: AUTH_SECRET is missing or shorter than " +
      `${MIN_SECRET_LENGTH} characters, which would leave session tokens forgeable`,
  );
  return false;
}

const configuredAuthUrl = process.env.AUTH_URL?.trim();
const secureCookies = configuredAuthUrl
  ? configuredAuthUrl.startsWith("https://")
  : process.env.NODE_ENV === "production";

const HOST_ONLY_COOKIES = {
  sessionToken: { name: "__Host-authjs.session-token" },
  callbackUrl: { name: "__Host-authjs.callback-url" },
  pkceCodeVerifier: { name: "__Host-authjs.pkce.code_verifier" },
  state: { name: "__Host-authjs.state" },
  nonce: { name: "__Host-authjs.nonce" },
};

export interface SignInProvider {
  id: string;
  label: string;
}

export function signInProviders(): SignInProvider[] {
  const providers: SignInProvider[] = [];

  if (isGitHubConfigured()) {
    providers.push({ id: GITHUB_PROVIDER_ID, label: "Continue with GitHub" });
  }
  if (isOidcConfigured()) {
    providers.push({ id: OIDC_PROVIDER_ID, label: `Continue with ${oidcDisplayName()}` });
  }

  return providers;
}

export function stillAuthorized(token: JWT): boolean {
  if (!isSessionCurrent(token.signedInAt)) {
    logger.warn("Portal session rejected: its sign-in is too old, revoked or not recorded");
    return false;
  }

  switch (token.provider) {
    case GITHUB_PROVIDER_ID:
      return (
        isGitHubConfigured() &&
        reauthorizeGitHub(
          { login: token.username ?? "", subject: token.subject ?? "" },
          token.githubGrant,
        )
      );

    case OIDC_PROVIDER_ID:
      return (
        isOidcConfigured() &&
        authorizeOidcIdentity({
          subject: token.subject ?? "",
          email: token.verifiedEmail ?? "",
          groups: token.groups ?? [],
        })
      );

    default:
      logger.warn("Portal session rejected: unknown or missing provider", {
        provider: token.provider ?? "(none)",
      });
      return false;
  }
}

export function describeAccess(token: JWT): string {
  if (token.provider === GITHUB_PROVIDER_ID) {
    const grant = token.githubGrant;
    if (!grant) return "GitHub";
    if (grant.via === "user") return "GitHub user allow-list";
    return grant.team
      ? `GitHub team ${grant.org}/${grant.team}`
      : `GitHub organization ${grant.org}`;
  }
  if (token.provider === OIDC_PROVIDER_ID) {
    return `${oidcDisplayName()} allow-list`;
  }
  return "Unknown";
}

export function sessionKey(session: Session): string {
  const provider = session.user?.provider ?? "unknown";
  const subject = session.user?.subject ?? session.user?.username ?? "unknown";

  return `${provider}:${subject}`;
}

function configuredProviders(): Provider[] {
  const providers: Provider[] = [];

  if (isGitHubConfigured()) providers.push(githubProvider());
  if (isOidcConfigured()) providers.push(oidcProvider());

  if (!providers.length) {
    logger.warn(
      "No authentication provider is configured — set AUTH_GITHUB_ID/SECRET or " +
        "AUTH_OIDC_ISSUER/ID/SECRET, or nobody can sign in to the portal",
    );
  }

  return providers;
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: configuredProviders(),
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
  jwt: { maxAge: SESSION_MAX_AGE_SECONDS },
  trustHost: true,
  useSecureCookies: secureCookies,
  ...(secureCookies ? { cookies: HOST_ONLY_COOKIES } : {}),
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    redirect({ url, baseUrl }) {
      return safeAuthRedirect(url, baseUrl);
    },

    async signIn({ account, profile }) {
      if (!hasUsableSecret()) return false;

      if (!isSessionCurrent(Date.now())) {
        logger.warn("Portal sign-in denied: PORTAL_SESSIONS_VALID_FROM refuses new sessions");
        return false;
      }

      const claims = profile as Record<string, unknown> | undefined;

      switch (account?.provider) {
        case GITHUB_PROVIDER_ID:
          return (await authorizeGitHub(claims, account.access_token)) !== null;
        case OIDC_PROVIDER_ID:
          return authorizeOidc(claims);
        default:
          logger.warn("Portal sign-in denied: unknown provider", {
            provider: account?.provider ?? "(none)",
          });
          return false;
      }
    },

    async jwt({ token, account, profile }) {
      if (!hasUsableSecret()) return null;

      if (account) token.signedInAt = Date.now();

      const claims = profile as Record<string, unknown> | undefined;

      if (account?.provider === GITHUB_PROVIDER_ID) {
        token.provider = GITHUB_PROVIDER_ID;
        token.username = githubUsername(claims) || token.username;
        token.subject = githubSubject(claims) || token.subject;
        const grant = await authorizeGitHub(claims, account.access_token);
        if (!grant) return null;
        token.githubGrant = grant;
      } else if (account?.provider === OIDC_PROVIDER_ID) {
        const identity = oidcIdentity(claims);

        token.provider = OIDC_PROVIDER_ID;
        token.username = oidcUsername(claims) || token.username;
        token.subject = identity.subject || token.subject;
        token.verifiedEmail = identity.email;
        token.groups = identity.groups;
      }

      return stillAuthorized(token) ? token : null;
    },

    async session({ session, token }) {
      if (session.user && typeof token.username === "string") {
        session.user.username = token.username;
      }
      if (session.user && typeof token.provider === "string") {
        session.user.provider = token.provider;
      }
      if (session.user && typeof token.subject === "string") {
        session.user.subject = token.subject;
      }
      if (session.user) {
        session.user.access = describeAccess(token);
      }
      return session;
    },
  },
});
