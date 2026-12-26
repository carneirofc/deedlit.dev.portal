import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGIN = "https://portal.example.com";
const ISSUER = "https://id.example.com";
const HOUR = 60 * 60 * 1000;

type Handlers = typeof import("./auth")["handlers"];
type CookieJar = Map<string, string>;

const header = (jar: CookieJar) => [...jar].map(([name, value]) => `${name}=${value}`).join("; ");

function collect(jar: CookieJar, response: Response): void {
  for (const cookie of response.headers.getSetCookie()) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
    if (value) jar.set(name, value);
    else jar.delete(name);
  }
}

async function call(handlers: Handlers, jar: CookieJar, path: string, form?: URLSearchParams) {
  const request = new NextRequest(`${ORIGIN}/api/auth/${path}`, {
    method: form ? "POST" : "GET",
    headers: { cookie: header(jar) },
    ...(form ? { body: form } : {}),
  });
  const response = await (form ? handlers.POST(request) : handlers.GET(request));
  collect(jar, response);
  return response;
}

function mockProviders(): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://github.com/login/oauth/access_token") {
      return Response.json({ access_token: "t", token_type: "bearer", scope: "read:user" });
    }
    if (url === "https://api.github.com/user") {
      return Response.json({ id: 42, login: "alice", name: "Alice", email: "a@example.com" });
    }
    if (url === `${ISSUER}/.well-known/openid-configuration`) {
      return Response.json({
        issuer: ISSUER,
        authorization_endpoint: `${ISSUER}/authorize`,
        token_endpoint: `${ISSUER}/token`,
        jwks_uri: `${ISSUER}/jwks`,
      });
    }
    throw new Error(`Unexpected request to ${url}`);
  });
}

async function loadAuth() {
  vi.resetModules();
  return await import("./auth");
}

async function startSignIn(handlers: Handlers, jar: CookieJar, provider: string): Promise<void> {
  const { csrfToken } = await (await call(handlers, jar, "csrf")).json();
  await call(handlers, jar, `signin/${provider}`, new URLSearchParams({ csrfToken }));
}

async function signIn(jar: CookieJar = new Map()) {
  const { handlers } = await loadAuth();
  await startSignIn(handlers, jar, "github");
  const signedIn = await call(handlers, jar, "callback/github?code=c");
  const issued = signedIn.headers.getSetCookie().filter((set) => set.includes("session-token="));
  return { handlers, jar, issued };
}

const usernameIn = async (response: Response) => (await response.json())?.user?.username;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-06-15T12:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("AUTH_URL", ORIGIN);
  vi.stubEnv("AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("AUTH_GITHUB_ID", "id");
  vi.stubEnv("AUTH_GITHUB_SECRET", "secret");
  vi.stubEnv("AUTH_OIDC_ISSUER", ISSUER);
  vi.stubEnv("AUTH_OIDC_ID", "id");
  vi.stubEnv("AUTH_OIDC_SECRET", "secret");
  vi.stubEnv("AUTH_ALLOWED_GITHUB_USERS", "alice:42");
  vi.stubEnv("AUTH_ALLOWED_GITHUB_ORG", "");
  vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "");
  mockProviders();
});
afterEach(() => vi.useRealTimers());

describe("cookie names", () => {
  const PLANTED = ["session-token", "session-token.0", "callback-url", "pkce.code_verifier"];
  const plant = (jar: CookieJar) => {
    for (const name of PLANTED) jar.set(`__Secure-authjs.${name}`, "x:y");
  };

  it.each(["github", "oidc"])("are all host-only over https, signing in with %s", async (id) => {
    const { handlers } = await loadAuth();
    const jar: CookieJar = new Map();
    await startSignIn(handlers, jar, id);
    expect(jar.size).toBeGreaterThanOrEqual(3);
    expect([...jar.keys()].filter((name) => !name.startsWith("__Host-"))).toEqual([]);
  });

  it("come with the attributes browsers demand of a host-only cookie", async () => {
    const { issued } = await signIn();
    expect(issued).toHaveLength(1);
    expect(issued[0]).toMatch(/^__Host-authjs\.session-token=/);
    expect(issued[0]).toMatch(/; Path=\/;.*; HttpOnly; Secure; SameSite=Lax$/i);
    expect(issued[0]).not.toMatch(/; Domain=/i);
  });

  it("keep a session safe from cookies a sibling host planted for the whole domain", async () => {
    const { handlers, jar } = await signIn();
    plant(jar);
    expect(await usernameIn(await call(handlers, jar, "session"))).toBe("alice");
  });

  it("keep sign-in safe from them too", async () => {
    const jar: CookieJar = new Map();
    plant(jar);
    const { handlers } = await signIn(jar);
    expect(await usernameIn(await call(handlers, jar, "session"))).toBe("alice");
  });

  it("have no prefix over plain http, where browsers would refuse it", async () => {
    vi.stubEnv("AUTH_URL", "http://localhost:3001");
    const { jar } = await signIn();
    expect([...jar.keys()].filter((name) => name.startsWith("__"))).toEqual([]);
  });
});

describe("a session cookie", () => {
  it("cannot be kept alive past a day by using it", async () => {
    const { handlers, jar } = await signIn();

    for (let hours = 6; hours < 24; hours += 6) {
      vi.advanceTimersByTime(6 * HOUR);
      expect(await usernameIn(await call(handlers, jar, "session"))).toBe("alice");
    }

    vi.advanceTimersByTime(6 * HOUR);
    expect(await usernameIn(await call(handlers, jar, "session"))).toBeUndefined();
  });

  it("stops working once PORTAL_SESSIONS_VALID_FROM passes its sign-in", async () => {
    const { handlers, jar } = await signIn();
    vi.advanceTimersByTime(HOUR);
    const copied = new Map(jar);
    expect(await usernameIn(await call(handlers, jar, "session"))).toBe("alice");

    vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "2026-06-15T12:30:00Z");
    expect(await usernameIn(await call(handlers, copied, "session"))).toBeUndefined();
  });

  it("is not issued while every new session would be refused", async () => {
    vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "2026-06-16");
    const { jar } = await signIn();
    expect([...jar.keys()].filter((name) => name.includes("session-token"))).toEqual([]);
  });
});
