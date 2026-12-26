import { discoverServices } from "@/features/services/server/discover";
import { checkServices } from "@/features/services/server/health";
import type {
  BoardApp,
  DiscoveryFailure,
  LocalServiceApp,
  ServiceHealthMap,
} from "@/features/services/types";

const TTL_MS = 15_000;

const FAILURE_TTL_MS = 5_000;

export const COLLECT_DEADLINE_MS = 16_000;

export interface PortalSnapshot {
  apps: BoardApp[];
  health: ServiceHealthMap;
  collectedAt: string;
  degraded?: {
    reason: DiscoveryFailure;
    since: string;
    servingLastGood: boolean;
  };
}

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

function toBoardApp({ probeUrl: _probeUrl, ...app }: LocalServiceApp): BoardApp {
  return app;
}

async function collect(): Promise<PortalSnapshot> {
  const discovery = await discoverServices();
  if (!discovery.ok) return degradedSnapshot(discovery.reason);

  const health = await checkServices(discovery.apps);
  const snapshot: PortalSnapshot = {
    apps: discovery.apps.map(toBoardApp),
    health,
    collectedAt: new Date().toISOString(),
  };

  lastGood = snapshot;
  failingSince = null;
  return snapshot;
}

function withDeadline(work: Promise<PortalSnapshot>): Promise<PortalSnapshot> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<PortalSnapshot>((resolve) => {
    timer = setTimeout(() => resolve(degradedSnapshot("unreachable")), COLLECT_DEADLINE_MS);
  });

  const settled = work.catch(() => degradedSnapshot("unreachable"));
  return Promise.race([settled, deadline]).finally(() => clearTimeout(timer));
}

export async function getPortalSnapshot(): Promise<PortalSnapshot> {
  if (cached && Date.now() < cached.expiresAt) return cached.snapshot;

  if (inFlight) return await inFlight;

  inFlight = withDeadline(collect())
    .then((snapshot) => {
      const ttl = snapshot.degraded ? FAILURE_TTL_MS : TTL_MS;
      cached = { expiresAt: Date.now() + ttl, snapshot };
      return snapshot;
    })
    .finally(() => {
      inFlight = null;
    });

  return await inFlight;
}

export function invalidatePortalSnapshot(): void {
  cached = null;
}
