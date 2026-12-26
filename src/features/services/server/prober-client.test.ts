import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PortalSnapshot } from "@/features/services/types";
import { logger } from "@/lib/logger";
import { API_DEADLINE_MS } from "./discover";
import { PROBE_TIMEOUT_MS } from "./health";
import { MAX_SNAPSHOT_BYTES, PROBER_TIMEOUT_MS, readFromProber } from "./prober-client";
import { COLLECT_DEADLINE_MS } from "./snapshot-cache";

const AT = "2026-06-15T12:00:00.000Z";
const SNAPSHOT: PortalSnapshot = {
  apps: [
    {
      id: "a",
      name: "A",
      host: "a.example.com",
      url: "https://a.example.com/home",
      links: [{ label: "Admin", url: "https://admin.example.com/" }],
      description: "",
      namespace: "apps",
      category: "ops",
      icon: "generic",
      order: 1,
    },
    {
      id: "b",
      name: "B",
      host: "b.example.com",
      url: "https://b.example.com",
      description: "Second",
      category: "other",
      icon: "books",
      order: 2,
    },
  ],
  health: {
    a: { state: "up", responseTime: 12, checkedAt: AT },
    b: { state: "down", responseTime: 3000, detail: "HTTP 502", checkedAt: AT },
  },
  collectedAt: AT,
};
const UNAVAILABLE = { ok: false, reason: "prober-unavailable" };

const servers: Server[] = [];
beforeEach(() => {
  vi.spyOn(logger, "error").mockImplementation(() => {});
});
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

async function prober(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const answering = (body: unknown) =>
  prober((_request, response) => {
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  });

describe("readFromProber", () => {
  it("asks for /snapshot and returns what the board needs", async () => {
    const asked: (string | undefined)[] = [];
    const base = await prober((request, response) => {
      asked.push(`${request.method} ${request.url}`);
      response.end(JSON.stringify(SNAPSHOT));
    });

    expect(await readFromProber(base)).toEqual({ ok: true, snapshot: SNAPSHOT });
    expect(await readFromProber(`${base}/`)).toEqual({ ok: true, snapshot: SNAPSHOT });
    expect(asked).toEqual(["GET /snapshot", "GET /snapshot"]);
  });

  it("drops every field the board does not know", async () => {
    const base = await answering({
      ...SNAPSHOT,
      extra: 1,
      apps: SNAPSHOT.apps.map((app) => ({ ...app, probeUrl: "http://a.apps.svc.cluster.local/" })),
      health: { ...SNAPSHOT.health, ghost: { state: "up", checkedAt: AT } },
    });
    expect(JSON.parse(JSON.stringify(await readFromProber(base)))).toStrictEqual({
      ok: true,
      snapshot: SNAPSHOT,
    });
  });

  it("passes on a stale list the prober still has", async () => {
    const stale = {
      ...SNAPSHOT,
      degraded: { reason: "rbac", since: AT, servingLastGood: true },
    };
    expect(await readFromProber(await answering(stale))).toEqual({ ok: true, snapshot: stale });
  });

  it("reports the prober's own reason when it has no list at all", async () => {
    const lost = {
      apps: [],
      health: {},
      collectedAt: AT,
      degraded: { reason: "rbac", since: AT, servingLastGood: false },
    };
    expect(await readFromProber(await answering(lost))).toEqual({ ok: false, reason: "rbac" });
  });

  const [first, second] = SNAPSHOT.apps;
  const withApp = (change: object) => ({ ...SNAPSHOT, apps: [{ ...first, ...change }, second] });
  const withHealth = (change: object) => ({
    ...SNAPSHOT,
    health: { ...SNAPSHOT.health, a: { ...SNAPSHOT.health.a, ...change } },
  });

  it.each<[string, unknown]>([
    ["nothing", ""],
    ["text that is not JSON", "<html>"],
    ["null", "null"],
    ["a list", []],
    ["no apps", { ...SNAPSHOT, apps: undefined }],
    ["apps that are not a list", { ...SNAPSHOT, apps: { a: first } }],
    ["an app that is not an object", { ...SNAPSHOT, apps: ["a"] }],
    ["an app without an id", withApp({ id: "" })],
    ["two apps with one id", withApp({ id: "b" })],
    ["an app without a name", withApp({ name: undefined })],
    ["a script address", withApp({ url: "javascript:alert(1)" })],
    ["a plain http address", withApp({ url: "http://a.example.com" })],
    ["an address with credentials", withApp({ url: "https://user@a.example.com" })],
    ["a script link", withApp({ links: [{ label: "x", url: "javascript:alert(1)" }] })],
    ["links that are not a list", withApp({ links: "x" })],
    ["an unknown category", withApp({ category: "constructor" })],
    ["an unknown icon", withApp({ icon: "skull" })],
    ["an order that is not a number", withApp({ order: "1" })],
    ["an app without health", { ...SNAPSHOT, health: { b: SNAPSHOT.health.b } }],
    ["health inherited from Object", { ...withApp({ id: "constructor" }) }],
    ["an unknown state", withHealth({ state: "maybe" })],
    ["a negative response time", withHealth({ responseTime: -1 })],
    ["a check time that is not a time", withHealth({ checkedAt: "now" })],
    ["a collection time that is not a time", { ...SNAPSHOT, collectedAt: 5 }],
    ["an unknown failure", { ...SNAPSHOT, degraded: { reason: "x", since: AT } }],
    [
      "a failure that does not say what is shown",
      { ...SNAPSHOT, degraded: { reason: "rbac", since: AT, servingLastGood: "no" } },
    ],
  ])("refuses %s", async (_label, body) => {
    expect(await readFromProber(await answering(body))).toEqual(UNAVAILABLE);
  });

  it.each([204, 301, 404, 500])("refuses a %d answer", async (status) => {
    const target = await answering(SNAPSHOT);
    const base = await prober((_request, response) => {
      response.writeHead(status, { Location: `${target}/snapshot` });
      response.end(status === 204 ? undefined : JSON.stringify(SNAPSHOT));
    });
    expect(await readFromProber(base)).toEqual(UNAVAILABLE);
  });

  it("stops reading an answer that is too large, whatever length it declares", async () => {
    let sent = 0;
    const chunk = " ".repeat(64 * 1024);
    const base = await prober((_request, response) => {
      const pump = () => {
        while (!response.destroyed) {
          sent += chunk.length;
          if (!response.write(chunk)) {
            response.once("drain", pump);
            return;
          }
        }
      };
      pump();
    });

    expect(await readFromProber(base)).toEqual(UNAVAILABLE);
    expect(sent).toBeLessThan(MAX_SNAPSHOT_BYTES * 16);
    expect(await readFromProber(await answering(" ".repeat(MAX_SNAPSHOT_BYTES + 1)))).toEqual(
      UNAVAILABLE,
    );
  });

  it("outwaits a prober that is itself waiting for the cluster and a silent service", () => {
    expect(PROBER_TIMEOUT_MS).toBeGreaterThan(API_DEADLINE_MS + PROBE_TIMEOUT_MS);
    expect(PROBER_TIMEOUT_MS).toBeLessThan(COLLECT_DEADLINE_MS);
  });

  it("gives up on a prober that is down or never finishes", async () => {
    const down = await prober(() => {});
    servers.pop()?.close();
    expect(await readFromProber(down)).toEqual(UNAVAILABLE);

    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      expect(ms).toBe(PROBER_TIMEOUT_MS);
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), 50);
      return controller.signal;
    });
    const stalled = await prober((_request, response) => {
      response.write('{"apps":');
    });
    expect(await readFromProber(stalled)).toEqual(UNAVAILABLE);
  });

  it.each(["prober:3001", "ftp://prober.example.com", "http://user:pass@prober.example.com", "x"])(
    "refuses to read from %s",
    async (base) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      expect(await readFromProber(base)).toEqual(UNAVAILABLE);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});
