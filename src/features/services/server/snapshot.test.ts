import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalServiceApp } from "@/features/services/types";

const discoverServices = vi.fn();
const checkServices = vi.fn();
const readFromProber = vi.fn();
const loaded = vi.fn();

vi.mock("@/features/services/server/discover", () => {
  loaded("discover");
  return { discoverServices };
});
vi.mock("@/features/services/server/health", () => {
  loaded("health");
  return { checkServices };
});
vi.mock("@/features/services/server/prober-client", () => ({ readFromProber }));

const app: LocalServiceApp = {
  id: "a",
  name: "A",
  host: "a.deedlit.dev",
  url: "https://a.deedlit.dev",
  description: "",
  category: "other",
  icon: "generic",
  order: 0,
};

async function load() {
  vi.resetModules();
  return await import("./snapshot");
}

beforeEach(() => {
  vi.useFakeTimers({ now: 0 });
  vi.stubEnv("PORTAL_PROBER_URL", "");
  discoverServices.mockReset();
  checkServices.mockReset();
  checkServices.mockResolvedValue({ a: { state: "up", checkedAt: "t" } });
});
afterEach(() => vi.useRealTimers());

describe("getPortalSnapshot", () => {
  it("probes the internal address of a service and leaves it out of the result", async () => {
    const { getPortalSnapshot } = await load();
    const probed = { ...app, probeUrl: "http://a.apps.svc.cluster.local:80/" };
    discoverServices.mockResolvedValue({ ok: true, apps: [probed], source: "cluster" });

    const snapshot = await getPortalSnapshot();

    expect(checkServices).toHaveBeenCalledWith([probed]);
    expect(snapshot.apps).toStrictEqual([app]);
    expect(JSON.stringify(snapshot)).not.toContain("svc.cluster.local");
  });

  it("coalesces concurrent readers and caches a good snapshot", async () => {
    const { getPortalSnapshot } = await load();
    discoverServices.mockResolvedValue({ ok: true, apps: [app], source: "cluster" });

    const [first, second] = await Promise.all([getPortalSnapshot(), getPortalSnapshot()]);
    await getPortalSnapshot();

    expect(first).toBe(second);
    expect(first.degraded).toBeUndefined();
    expect(discoverServices).toHaveBeenCalledTimes(1);
  });

  it("does not wedge when discovery never settles, and starts afresh next time", async () => {
    const { getPortalSnapshot } = await load();
    const { COLLECT_DEADLINE_MS } = await import("./snapshot-cache");
    discoverServices.mockReturnValueOnce(new Promise(() => {}));

    const pending = getPortalSnapshot();
    await vi.advanceTimersByTimeAsync(COLLECT_DEADLINE_MS);
    const snapshot = await pending;

    expect(snapshot.degraded).toMatchObject({ reason: "unreachable", servingLastGood: false });
    expect(snapshot.apps).toEqual([]);

    discoverServices.mockResolvedValue({ ok: true, apps: [app], source: "cluster" });
    await vi.advanceTimersByTimeAsync(5_000);
    expect((await getPortalSnapshot()).apps).toEqual([app]);
  });

  it("serves the last good snapshot, marked degraded, when discovery fails", async () => {
    const { getPortalSnapshot, invalidatePortalSnapshot } = await load();
    discoverServices.mockResolvedValueOnce({ ok: true, apps: [app], source: "cluster" });
    const good = await getPortalSnapshot();

    discoverServices.mockResolvedValue({ ok: false, reason: "rbac" });
    invalidatePortalSnapshot();
    const degraded = await getPortalSnapshot();

    expect(degraded.apps).toEqual([app]);
    expect(degraded.collectedAt).toBe(good.collectedAt);
    expect(degraded.degraded).toMatchObject({ reason: "rbac", servingLastGood: true });
  });

  it("treats a thrown collection as a failure, not an error page", async () => {
    const { getPortalSnapshot } = await load();
    discoverServices.mockRejectedValue(new Error("boom"));

    expect((await getPortalSnapshot()).degraded?.reason).toBe("unreachable");
  });

  it("caches a failure only briefly", async () => {
    const { getPortalSnapshot } = await load();
    discoverServices.mockResolvedValue({ ok: false, reason: "unauthenticated" });

    await getPortalSnapshot();
    await getPortalSnapshot();
    expect(discoverServices).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(5_000);
    await getPortalSnapshot();
    expect(discoverServices).toHaveBeenCalledTimes(2);
  });
});

describe("getPortalSnapshot with PORTAL_PROBER_URL set", () => {
  const PROBER = "http://prober.example.internal:3001";
  const good = { apps: [app], health: {}, collectedAt: "2026-06-15T12:00:00.000Z" };

  beforeEach(() => {
    vi.stubEnv("PORTAL_PROBER_URL", ` ${PROBER} `);
    readFromProber.mockReset();
    loaded.mockReset();
  });

  it("reads the prober and never loads discovery or probing", async () => {
    const { getPortalSnapshot } = await load();
    readFromProber.mockResolvedValue({ ok: true, snapshot: good });

    const [first] = await Promise.all([getPortalSnapshot(), getPortalSnapshot()]);
    await getPortalSnapshot();

    expect(first).toEqual(good);
    expect(readFromProber.mock.calls).toEqual([[PROBER]]);
    expect(loaded).not.toHaveBeenCalled();
  });

  it("does not collect by itself when the prober fails, whatever the setting holds", async () => {
    readFromProber.mockResolvedValue({ ok: false, reason: "prober-unavailable" });
    for (const configured of [PROBER, "not a url", "0"]) {
      vi.stubEnv("PORTAL_PROBER_URL", configured);
      const { getPortalSnapshot } = await load();
      expect(await getPortalSnapshot()).toMatchObject({
        apps: [],
        degraded: { reason: "prober-unavailable", servingLastGood: false },
      });
    }
    expect(loaded).not.toHaveBeenCalled();
    expect(discoverServices).not.toHaveBeenCalled();
  });

  it("keeps showing the last list it read, marked degraded, while the prober is down", async () => {
    const { getPortalSnapshot, invalidatePortalSnapshot } = await load();
    readFromProber.mockResolvedValueOnce({ ok: true, snapshot: good });
    await getPortalSnapshot();

    readFromProber.mockResolvedValue({ ok: false, reason: "prober-unavailable" });
    invalidatePortalSnapshot();
    expect(await getPortalSnapshot()).toMatchObject({
      ...good,
      degraded: { reason: "prober-unavailable", servingLastGood: true },
    });
  });

  it("keeps the prober's own account of a failure", async () => {
    const { getPortalSnapshot, invalidatePortalSnapshot } = await load();
    const degraded = { reason: "rbac", since: "2026-06-15T11:00:00.000Z", servingLastGood: true };
    readFromProber.mockResolvedValueOnce({ ok: true, snapshot: { ...good, degraded } });
    expect(await getPortalSnapshot()).toEqual({ ...good, degraded });

    readFromProber.mockResolvedValue({ ok: false, reason: "prober-unavailable" });
    invalidatePortalSnapshot();
    expect((await getPortalSnapshot()).degraded).toEqual({
      ...degraded,
      reason: "prober-unavailable",
    });
  });
});
