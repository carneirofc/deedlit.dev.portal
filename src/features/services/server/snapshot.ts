import { createSnapshotCache, type Reading } from "@/features/services/server/snapshot-cache";

async function readServices(): Promise<Reading> {
  const { collectServices } = await import("@/features/services/server/collect");
  return await collectServices();
}

const snapshots = createSnapshotCache(readServices);

export const getPortalSnapshot = snapshots.get;

export const invalidatePortalSnapshot = snapshots.invalidate;
