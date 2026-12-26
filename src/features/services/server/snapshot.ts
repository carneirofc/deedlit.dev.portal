import { readFromProber } from "@/features/services/server/prober-client";
import { createSnapshotCache, type Reading } from "@/features/services/server/snapshot-cache";

async function readServices(): Promise<Reading> {
  const prober = process.env.PORTAL_PROBER_URL?.trim();
  if (prober) return await readFromProber(prober);

  const { collectServices } = await import("@/features/services/server/collect");
  return await collectServices();
}

const snapshots = createSnapshotCache(readServices);

export const getPortalSnapshot = snapshots.get;

export const invalidatePortalSnapshot = snapshots.invalidate;
