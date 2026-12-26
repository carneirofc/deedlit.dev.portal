import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIGIN = "https://portal.example.com";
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

function mockGitHub(): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://github.com/login/oauth/access_token") {
      return Response.json({ access_token: "t", token_type: "bearer", scope: "read:user" });
    }
    if (url === "https://api.github.com/user") {
      return Response.json({ id: 42, login: "alice", name: "Alice", email: "a@example.com" });
    }
    throw new Error(`Unexpected request to ${url}`);
  });
}

async function signIn(): Promise<{ handlers: Handlers; jar: CookieJar }> {
  vi.resetModules();
  const { handlers } = await import("./auth");
  const jar: CookieJar = new Map();
  const { csrfToken } = await (await call(handlers, jar, "csrf")).json();
  await call(handlers, jar, "signin/github", new URLSearchParams({ csrfToken }));
  await call(handlers, jar, "callback/github?code=c");
  return { handlers, jar };
}

const usernameIn = async (response: Response) => (await response.json())?.user?.username;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-06-15T12:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("AUTH_URL", ORIGIN);
  vi.stubEnv("AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("AUTH_GITHUB_ID", "id");
  vi.stubEnv("AUTH_GITHUB_SECRET", "secret");
  vi.stubEnv("AUTH_ALLOWED_GITHUB_USERS", "alice:42");
  vi.stubEnv("AUTH_ALLOWED_GITHUB_ORG", "");
  vi.stubEnv("PORTAL_SESSIONS_VALID_FROM", "");
  mockGitHub();
});
afterEach(() => vi.useRealTimers());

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
