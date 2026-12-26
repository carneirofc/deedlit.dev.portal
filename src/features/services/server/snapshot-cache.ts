import type { DiscoveryFailure, PortalSnapshot } from "../types.ts";

const TTL_MS = 15_000;

const FAILURE_TTL_MS = 5_000;

export const COLLECT_DEADLINE_MS = 16_000;

export type Reading =
  { ok: true; snapshot: PortalSnapshot } | { ok: false; reason: DiscoveryFailure };

export interface SnapshotCache {
  get: () => Promise<PortalSnapshot>;
  invalidate: () => void;
}

export function createSnapshotCache(read: () => Promise<Reading>): SnapshotCache {
  let cached: { expiresAt: number; snapshot: PortalSnapshot } | null = null;
  let inFlight: Promise<PortalSnapshot> | null = null;
  let lastGood: PortalSnapshot | null = null;
  let failingSince: string | null = null;

  function degradedSnapshot(reason: DiscoveryFailure): PortalSnapshot {
    failingSince ??= new Date().toISOString();

    const base = lastGood ?? { apps: [], health: {}, collectedAt: failingSince };
    return {
      ...base,
      degraded: { reason, since: failingSince, servingLastGood: lastGood !== null },
    };
  }

  async function refresh(): Promise<PortalSnapshot> {
    const reading = await read();
    if (!reading.ok) return degradedSnapshot(reading.reason);

    const { degraded, ...good } = reading.snapshot;
    lastGood = good;
    failingSince = degraded?.since ?? null;
    return reading.snapshot;
  }

  function withDeadline(work: Promise<PortalSnapshot>): Promise<PortalSnapshot> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<PortalSnapshot>((resolve) => {
      timer = setTimeout(() => resolve(degradedSnapshot("unreachable")), COLLECT_DEADLINE_MS);
    });

    const settled = work.catch(() => degradedSnapshot("unreachable"));
    return Promise.race([settled, deadline]).finally(() => clearTimeout(timer));
  }

  return {
    async get() {
      if (cached && Date.now() < cached.expiresAt) return cached.snapshot;

      if (inFlight) return await inFlight;

      inFlight = withDeadline(refresh())
        .then((snapshot) => {
          const ttl = snapshot.degraded ? FAILURE_TTL_MS : TTL_MS;
          cached = { expiresAt: Date.now() + ttl, snapshot };
          return snapshot;
        })
        .finally(() => {
          inFlight = null;
        });

      return await inFlight;
    },

    invalidate() {
      cached = null;
    },
  };
}
